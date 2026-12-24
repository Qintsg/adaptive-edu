#!/user/bin/env python
# -*- coding: UTF-8 -*-
"""MEFKT v4 模型公开接口的行为回归测试。
@Project : adaptive-edu
@File : test_mefkt_v4.py
@Author : Qintsg
@Date : 2026-09-08
"""

from dataclasses import replace
from dataclasses import asdict
import io
import unittest
from unittest.mock import patch

import torch
from mefkt_model_config import lite_config
from mefkt_models import SequenceState, build_model, model_config_from_checkpoint


def build_v4(profile: str = "lite", **changes: object) -> torch.nn.Module:
    """用小题目目录构建显式 v4；changes 覆盖模型配置。"""
    if profile == "full":
        changes = dict(
            transformer_layers=2,
            transformer_heads=4,
            transformer_feedforward_dim=256,
            memory_size=4,
            **changes,
        )
    config = replace(lite_config(), profile=profile, architecture_version=4, **changes)
    return build_model(
        profile,
        4,
        torch.zeros(4, 391),
        torch.tensor([0, 0, 1, 1]),
        torch.tensor([[0, -1], [1, -1], [2, -1], [0, 1]]),
        2,
        3,
        config,
    ).eval()


class V4ModelTests(unittest.TestCase):
    """验证显式版本、隔离、因果性及推理一致性。"""

    def setUp(self) -> None:
        """固定随机种子和少核 CPU 验证预算。"""
        torch.manual_seed(23)
        torch.set_num_threads(2)

    def test_external_skill_overflow_is_rejected_not_aliased(self) -> None:
        """外部索引超出容量必须报错，不能与已学知识点混用槽。"""
        model = build_v4()
        with self.assertRaisesRegex(ValueError, "skill.*容量"):
            model(
                torch.tensor([[-1, -1]]),
                torch.tensor([[1, 0]]),
                torch.ones(1, 2),
                torch.ones(1, 2),
                sequence_valid_mask=torch.ones(1, 2, dtype=torch.bool),
                sequence_skill_indices=torch.tensor([[[7, -1], [39, -1]]]),
            )

    def test_equal_mean_but_different_weak_skills_are_distinguishable(self) -> None:
        """相同均值不能掩盖多知识点题目中的能力不均衡。"""
        model = build_v4()
        uniform = model.initial_state(1, torch.device("cpu"), torch.float32)
        uneven = model.initial_state(1, torch.device("cpu"), torch.float32)
        uneven.skill_memory[0, 0].fill_(0.8)
        uneven.skill_memory[0, 1].fill_(-0.8)
        empty = torch.empty(0, dtype=torch.long)
        with torch.no_grad():
            baseline, _ = model.predict_next(
                empty,
                empty,
                empty.float(),
                empty.float(),
                torch.tensor([3]),
                torch.zeros(1),
                initial_state=uniform,
            )
            changed, _ = model.predict_next(
                empty,
                empty,
                empty.float(),
                empty.float(),
                torch.tensor([3]),
                torch.zeros(1),
                initial_state=uneven,
            )
        self.assertFalse(torch.allclose(baseline, changed, atol=1e-7, rtol=0))

    def test_skill_read_decays_fast_memory_without_mutating_history(self) -> None:
        """候选只读访问应按间隔衰减，短期记忆衰减更快。"""
        model = build_v4()
        state = model.initial_state(1, torch.device("cpu"), torch.float32)
        state.skill_memory[0, 0].fill_(1)
        state.skill_attempts[0, 0] = 1
        before = state.skill_memory.clone()
        items = torch.tensor([0])
        skills = model.item_encoder.resolve_skill_indices(items)
        views = model.item_encoder(items)
        with torch.no_grad():
            recent = model.skill_tracker.read_candidates(
                state, items, skills, torch.zeros(1), views
            )
            delayed = model.skill_tracker.read_candidates(
                state, items, skills, torch.tensor([24.0]), views
            )
        dim = model.config.skill_memory_dim
        self.assertTrue(torch.all(delayed[0, :dim] < recent[0, :dim]))
        self.assertGreater(
            delayed[0, : dim // 2].mean(), delayed[0, dim // 2 : dim].mean()
        )
        self.assertTrue(torch.equal(state.skill_memory, before))

    def test_irt_discrimination_is_bounded_and_keeps_monotonicity(self) -> None:
        """可学习区分度不能为负或无界放大能力与难度。"""
        model = build_v4()
        config = model.config
        output = model.irt_head(
            torch.randn(4, config.state_dim),
            torch.randn(4, config.item_view_dim) * 20,
            torch.zeros(4, config.gap_embedding_dim),
            torch.randn(4, model.skill_tracker.feature_dim),
            torch.tensor([0, 0, 1, 2]),
        )
        self.assertTrue(
            torch.all((output.discrimination >= 0.5) & (output.discrimination <= 2.0))
        )
        ability_gradient, difficulty_gradient = torch.autograd.grad(
            output.logits.sum(),
            (output.ability, output.difficulty),
        )
        self.assertTrue(torch.all(ability_gradient > 0))
        self.assertTrue(torch.all(difficulty_gradient < 0))

    def test_full_and_lite_window_stream_and_candidates_agree(self) -> None:
        """长窗口与逐事件推理必须一致，候选读取不得改变缓存。"""
        items = torch.tensor([[0, 1, 3, 2, 1, 0, 3, 2, 0]])
        correct = torch.tensor([[1, 0, 1, 1, 0, 1, 0, 0, 1]])
        gaps = torch.arange(9).float().reshape(1, -1)
        response = torch.full_like(gaps, 10)
        for profile in ("lite", "full"):
            with self.subTest(profile=profile), torch.no_grad():
                model = build_v4(profile)
                expected, _, final = model(items, correct, gaps, response)
                state = None
                for index in range(items.size(1)):
                    sl = slice(index, index + 1)
                    actual, _, state = model(
                        items[:, sl],
                        correct[:, sl],
                        gaps[:, sl],
                        response[:, sl],
                        initial_state=state,
                    )
                    torch.testing.assert_close(
                        actual, expected[:, sl], atol=2e-6, rtol=1e-5
                    )
                torch.testing.assert_close(
                    state.context, final.context, atol=2e-6, rtol=1e-5
                )
                empty = torch.empty(0, dtype=torch.long)
                _, after = model.predict_next(
                    empty,
                    empty,
                    empty.float(),
                    empty.float(),
                    torch.tensor([0, 3]),
                    torch.ones(2),
                    initial_state=state,
                )
                if state.memory is not None:
                    self.assertTrue(torch.equal(after.memory, state.memory))

    def test_padding_does_not_change_effective_predictions_or_state(self) -> None:
        """前置和中间 padding 不应改变有效事件的预测和最终状态。"""
        for profile in ("lite", "full"):
            with self.subTest(profile=profile), torch.no_grad():
                model = build_v4(profile)
                items = torch.tensor([[0, 1, 3]])
                correct = torch.tensor([[1, 0, 1]])
                gaps = torch.ones(1, 3)
                expected, _, state = model(items, correct, gaps, gaps)
                padded = torch.tensor([[-1, 0, -1, 1, -1, 3]])
                actual, mask, padded_state = model(
                    padded,
                    torch.tensor([[0, 1, 0, 0, 0, 1]]),
                    torch.ones(1, 6),
                    torch.ones(1, 6),
                )
                torch.testing.assert_close(
                    actual[mask], expected.flatten(), atol=2e-6, rtol=1e-5
                )
                torch.testing.assert_close(
                    padded_state.context, state.context, atol=2e-6, rtol=1e-5
                )
                self.assertTrue(
                    torch.equal(padded_state.skill_attempts, state.skill_attempts)
                )

    def test_training_cli_opts_in_v4_without_changing_v3_default(self) -> None:
        """版本、消融和输出目录必须通过实际训练参数入口生效。"""
        import mefkt_training_args as training

        with patch("sys.argv", ["train", "--dataset", "synthetic"]):
            default = training.parse_training_args()
        self.assertEqual(default.architecture_version, 3)
        with patch(
            "sys.argv",
            [
                "train",
                "--dataset",
                "synthetic",
                "--architecture-version",
                "4",
                "--external-skill-slots",
                "256",
                "--disable-item-discrimination",
            ],
        ):
            args = training.parse_training_args()
        config = training.training_model_config(args)
        self.assertEqual(config.architecture_version, 4)
        self.assertEqual(config.external_skill_slots, 256)
        self.assertFalse(config.item_discrimination)
        self.assertIn("v4", args.output_dir)

    def test_current_answers_times_and_future_never_leak(self) -> None:
        """每个位置只能利用以前的答案和耗时，不得看到未来事件。"""
        for profile in ("lite", "full"):
            with self.subTest(profile=profile), torch.no_grad():
                model = build_v4(profile)
                items = torch.tensor([[0, 1, 3, 0, 2]])
                correct = torch.tensor([[1, 0, 1, 0, 1]])
                gaps = torch.ones(1, 5)
                response = gaps * 10
                baseline = model(items, correct, gaps, response)[0]
                for index in range(5):
                    changed = correct.clone()
                    changed[:, index:] = 1 - changed[:, index:]
                    changed_times = response.clone()
                    changed_times[:, index:] = 10000
                    actual = model(items, changed, gaps, changed_times)[0]
                    torch.testing.assert_close(
                        actual[:, : index + 1], baseline[:, : index + 1]
                    )

    def test_checkpoint_and_detached_state_restore_identical_predictions(self) -> None:
        """版本配置与完整缓存经序列化恢复后，后续预测必须一致。"""
        for profile in ("lite", "full"):
            with self.subTest(profile=profile), torch.no_grad():
                model = build_v4(profile)
                inputs = (
                    torch.tensor([[0, 1, 3]]),
                    torch.tensor([[1, 0, 1]]),
                    torch.ones(1, 3),
                    torch.ones(1, 3),
                )
                _, _, state = model(*inputs)
                payload = {
                    "model_state_dict": model.state_dict(),
                    "metadata": {"model": {"config": model.config.to_dict()}},
                    "sequence_state": asdict(state.detach()),
                }
                buffer = io.BytesIO()
                torch.save(payload, buffer)
                buffer.seek(0)
                saved = torch.load(buffer, weights_only=True)
                restored = build_model(
                    profile,
                    4,
                    torch.zeros(4, 391),
                    torch.tensor([0, 0, 1, 1]),
                    torch.tensor([[0, -1], [1, -1], [2, -1], [0, 1]]),
                    2,
                    3,
                    model_config_from_checkpoint(saved, profile),
                ).eval()
                restored.load_state_dict(saved["model_state_dict"], strict=True)
                expected = model(*inputs, initial_state=state)[0]
                actual = restored(
                    *inputs, initial_state=SequenceState(**saved["sequence_state"])
                )[0]
                torch.testing.assert_close(actual, expected, atol=0, rtol=0)

    def test_training_two_steps_has_finite_gradients_for_all_active_parameters(
        self,
    ) -> None:
        """Full/Lite 与各消融必须能连续反传，无闲置参数阻塞 DDP。"""
        from mefkt_training_core import train_epoch
        from torch.utils.data import DataLoader, TensorDataset

        items = torch.tensor([[0, 1, 3, 2, 0, 3], [1, 0, 2, 3, 1, 0]])
        correct = torch.tensor([[1, 0, 1, 0, 1, 0], [0, 1, 0, 1, 0, 1]])
        dataset = TensorDataset(
            items,
            correct,
            torch.ones(2, 6),
            torch.ones(2, 6),
            torch.ones(2, 6, dtype=torch.bool),
        )
        variants = [
            {},
            {"conditional_skill_read": False},
            {"skill_time_decay": False},
            {"item_discrimination": False},
        ]
        for profile in ("lite", "full"):
            for variant in variants:
                with self.subTest(profile=profile, variant=variant):
                    model = build_v4(profile, **variant).train()
                    optimizer = torch.optim.AdamW(model.parameters(), lr=6e-5)
                    for _ in range(2):
                        loss = train_epoch(
                            model,
                            DataLoader(dataset, batch_size=2),
                            optimizer,
                            torch.device("cpu"),
                            False,
                            torch.tensor([0, 0, 1, 1]),
                            0.5,
                        )
                        self.assertTrue(torch.isfinite(torch.tensor(loss)))
                        missing = [
                            name
                            for name, parameter in model.named_parameters()
                            if parameter.grad is None
                        ]
                        self.assertEqual(missing, [])
                        self.assertTrue(
                            all(
                                torch.isfinite(parameter.grad).all()
                                for parameter in model.parameters()
                            )
                        )

    def test_external_skill_capacity_can_cover_59_skills_without_cross_updates(
        self,
    ) -> None:
        """59 个 skill 可以无碰撞跟踪，访问 7 不得更新 39 或已知 skill。"""
        model = build_v4(external_skill_slots=128)
        with torch.no_grad():
            _, _, state = model(
                torch.tensor([[-1, -1]]),
                torch.tensor([[1, 0]]),
                torch.ones(1, 2),
                torch.ones(1, 2),
                sequence_valid_mask=torch.ones(1, 2, dtype=torch.bool),
                sequence_skill_indices=torch.tensor([[[7, -1], [58, -1]]]),
            )
        self.assertEqual(state.skill_attempts[0, 10].item(), 1)
        self.assertEqual(state.skill_attempts[0, 61].item(), 1)
        self.assertEqual(state.skill_attempts[0, 42].item(), 0)
        self.assertEqual(state.skill_attempts[0, :3].sum().item(), 0)

    def test_unsupported_checkpoint_version_is_rejected(self) -> None:
        """未知架构不能静默解释为旧版本。"""
        config = replace(lite_config(), architecture_version=99)
        with self.assertRaisesRegex(ValueError, "版本"):
            build_model(
                "lite",
                1,
                torch.zeros(1, 391),
                torch.zeros(1, dtype=torch.long),
                torch.zeros(1, 1, dtype=torch.long),
                1,
                1,
                config,
            )

    def test_resume_rejects_changed_ablation_configuration(self) -> None:
        """相同尺寸但不同消融的 checkpoint 不能静默续训。"""
        import mefkt_training_args as training

        config = build_v4().config
        saved = {"metadata": {"model": {"config": config.to_dict()}}}
        training.validate_resume_config(saved, config)
        with self.assertRaisesRegex(ValueError, "配置"):
            training.validate_resume_config(
                saved, replace(config, skill_time_decay=False)
            )

    def test_unknown_candidates_accept_explicit_empty_history_metadata(self) -> None:
        """冷启动/OOV 候选可显式提供零长度历史元数据，且顺序不影响概率。"""
        model = build_v4()
        empty = torch.empty(0, dtype=torch.long)
        content = torch.randn(2, 384)
        kwargs = dict(
            history_skill_indices=torch.empty(0, 2, dtype=torch.long),
            history_content_features=torch.empty(0, 384),
            history_features=torch.empty(0, 7),
        )
        with torch.no_grad():
            predictions, _ = model.predict_next(
                empty,
                empty,
                empty.float(),
                empty.float(),
                torch.tensor([-1, -1]),
                torch.ones(2),
                candidate_skill_indices=torch.tensor([[1, -1], [7, -1]]),
                candidate_content_features=content,
                **kwargs,
            )
            reversed_predictions, _ = model.predict_next(
                empty,
                empty,
                empty.float(),
                empty.float(),
                torch.tensor([-1, -1]),
                torch.ones(2),
                candidate_skill_indices=torch.tensor([[7, -1], [1, -1]]),
                candidate_content_features=content.flip(0),
                **kwargs,
            )
        self.assertTrue(torch.isfinite(predictions).all())
        torch.testing.assert_close(predictions, reversed_predictions.flip(0))

    def test_duplicate_skill_metadata_counts_one_attempt(self) -> None:
        """同一题重复列出的 skill 不应重复累计学习次数。"""
        model = build_v4()
        with torch.no_grad():
            _, _, state = model(
                torch.tensor([[-1]]),
                torch.tensor([[1]]),
                torch.ones(1, 1),
                torch.ones(1, 1),
                sequence_valid_mask=torch.ones(1, 1, dtype=torch.bool),
                sequence_skill_indices=torch.tensor([[[7, 7]]]),
            )
        self.assertEqual(state.skill_attempts[0, 10].item(), 1)

    def test_all_padding_is_a_state_noop_even_at_cold_start(self) -> None:
        """纯 padding 不应建立或更改冷启动缓存。"""
        for profile in ("lite", "full"):
            with self.subTest(profile=profile), torch.no_grad():
                model = build_v4(profile)
                state = model.initial_state(1, torch.device("cpu"), torch.float32)
                _, mask, after = model(
                    torch.full((1, 3), -1),
                    torch.zeros(1, 3, dtype=torch.long),
                    torch.ones(1, 3),
                    torch.ones(1, 3),
                    initial_state=state,
                )
                self.assertFalse(mask.any())
                self.assertIsNone(after.memory)
                self.assertTrue(torch.equal(after.context, state.context))

    def test_bfloat16_mixed_empty_rows_have_finite_gradients(self) -> None:
        """CPU bfloat16 检查混合全 padding 行；不等同 CUDA AMP 门禁。"""
        model = build_v4("full").train()
        items = torch.tensor([[0, 1, 3], [-1, -1, -1]])
        correct = torch.tensor([[1, 0, 1], [0, 0, 0]])
        with torch.autocast("cpu", dtype=torch.bfloat16):
            logits, mask, _ = model(items, correct, torch.ones(2, 3), torch.ones(2, 3))
            loss = torch.nn.functional.binary_cross_entropy_with_logits(
                logits[mask], correct[mask].float()
            )
        loss.backward()
        self.assertTrue(torch.isfinite(logits).all())
        self.assertTrue(
            all(
                torch.isfinite(p.grad).all()
                for p in model.parameters()
                if p.grad is not None
            )
        )


if __name__ == "__main__":
    unittest.main()
