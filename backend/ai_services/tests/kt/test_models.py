"""Regression tests for AI-facing student and search services."""

from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory
from typing import cast
from unittest.mock import patch

from django.test import SimpleTestCase

from ai_services.services.kt.prediction_support import (
    compact_answer_history,
    is_mefkt_prediction,
)
from assessments.services.assessment_helpers import INITIAL_MASTERY_PRIOR_MEAN
from tools.kt_synthetic import _build_kp_profiles, _simulate_student_sequence


class MEFKTServiceTests(SimpleTestCase):
    """Cover MEFKT model registration, metadata and runtime loading."""

    def test_mefkt_tool_paths_should_point_to_backend_models(self):
        """MEFKT CLI status paths should resolve to backend/models."""
        from tools.mefkt.paths import BASE_DIR, MEFKT_META_PATH, MEFKT_MODEL_PATH

        backend_root = Path(__file__).resolve().parents[3]

        self.assertEqual(BASE_DIR, backend_root)
        self.assertEqual(MEFKT_MODEL_PATH, backend_root / "models" / "MEFKT" / "mefkt_model.pt")
        self.assertEqual(MEFKT_META_PATH, backend_root / "models" / "MEFKT" / "mefkt_model.meta.json")

    def test_kt_service_model_info_should_expose_mefkt_config(self):
        """KT model-info payload should list MEFKT as an optional model."""
        from ai_services.services.kt.service import KnowledgeTracingService

        service = KnowledgeTracingService(
            enabled_models=["mefkt"],
            fusion_weights={"mefkt": 1.0},
            prediction_mode="single",
        )

        info = service.get_model_info()
        self.assertNotIn("dkt", info["models"])
        self.assertIn("mefkt", info["models"])
        self.assertEqual(
            info["models"]["mefkt"]["paper_doi"], "10.11896/jsjkx.250700092"
        )
        self.assertTrue(info["models"]["mefkt"]["is_enabled"])

    def test_kt_service_should_use_backend_model_path_by_default(self):
        """KT service should use backend/models as the default MEFKT checkpoint path."""
        from ai_services.services.kt.service import KnowledgeTracingService

        backend_root = Path(__file__).resolve().parents[3]
        expected_path = backend_root / "models" / "MEFKT" / "mefkt_model.pt"

        with patch.dict("os.environ", {}, clear=True):
            service = KnowledgeTracingService()

        self.assertEqual(Path(service.model_paths["mefkt"]), expected_path)

    def test_kt_service_should_fallback_when_env_model_path_is_stale(self):
        """A stale KT_MEFKT_MODEL_PATH should not hide the checked-in default model."""
        from ai_services.services.kt.service import KnowledgeTracingService

        backend_root = Path(__file__).resolve().parents[3]
        stale_path = backend_root / "old-project" / "models" / "MEFKT" / "mefkt_model.pt"
        expected_path = backend_root / "models" / "MEFKT" / "mefkt_model.pt"

        with patch.dict("os.environ", {"KT_MEFKT_MODEL_PATH": str(stale_path)}, clear=True):
            service = KnowledgeTracingService()

        self.assertEqual(Path(service.model_paths["mefkt"]), expected_path)

    def test_auto_load_model_should_fallback_when_env_model_path_is_stale(self):
        """MEFKT auto loader should load the default checkpoint when env path is stale."""
        from ai_services.services.mefkt.loader import auto_load_mefkt_model

        class FakePredictor:
            """Capture the model path passed into auto loader."""

            def __init__(self) -> None:
                self.model_path = ""
                self.metadata_path = None

            def load_model(self, model_path: str, metadata_path: str | None = None) -> bool:
                """Record load arguments and report success."""
                self.model_path = model_path
                self.metadata_path = metadata_path
                return True

        backend_root = Path(__file__).resolve().parents[3]
        stale_path = str(backend_root / "old-project" / "mefkt_model.pt")
        expected_path = backend_root / "models" / "MEFKT" / "mefkt_model.pt"
        predictor = FakePredictor()

        loaded = auto_load_mefkt_model(
            predictor,
            backend_root,
            {"KT_MEFKT_MODEL_PATH": stale_path},
        )

        self.assertTrue(loaded)
        self.assertEqual(Path(predictor.model_path), expected_path)
        self.assertIsNone(predictor.metadata_path)

    def test_mefkt_predictor_should_load_checkpoint_and_return_predictions(self):
        """A minimal MEFKT checkpoint should be loadable for KT prediction."""
        import json

        import torch

        from ai_services.services.mefkt.inference import MEFKTPredictor
        from models.MEFKT.model import MEFKTSequenceModel

        with TemporaryDirectory() as temp_dir:
            temp_path = Path(temp_dir)
            model_path = temp_path / "mefkt_demo.pt"
            meta_path = temp_path / "mefkt_demo.meta.json"

            model = MEFKTSequenceModel(
                item_count=2,
                item_embedding_dim=8,
                num_heads=2,
                head_dim=4,
            )
            with torch.no_grad():
                model.item_embedding.weight.fill_(0.25)

            metadata = {
                "item_count": 2,
                "item_ids": [101, 102],
                "item_names": ["知识点A", "知识点B"],
                "embedding_dim": 8,
                "num_heads": 2,
                "head_dim": 4,
                "training_mode": "knowledge_point",
                "paper_title": "融合多视角习题表征与遗忘机制的深度知识追踪",
                "paper_doi": "10.11896/jsjkx.250700092",
            }
            torch.save(
                {"state_dict": model.state_dict(), "metadata": metadata}, model_path
            )
            meta_path.write_text(
                json.dumps(metadata, ensure_ascii=False), encoding="utf-8"
            )

            predictor = MEFKTPredictor()
            self.assertTrue(predictor.load_model(str(model_path), str(meta_path)))

            result = predictor.predict(
                answer_history=[
                    {
                        "knowledge_point_id": 101,
                        "correct": 1,
                        "timestamp": "2026-04-01T08:00:00",
                    },
                    {
                        "knowledge_point_id": 101,
                        "correct": 0,
                        "timestamp": "2026-04-03T09:00:00",
                    },
                ],
                knowledge_point_ids=[101, 102],
            )

            # 显式收窄预测映射，避免测试场景中的 object 索引告警。
            predictions = cast(dict[int, float], result["predictions"])
            self.assertEqual(result["model_type"], "mefkt_real")
            self.assertIn(101, predictions)
            self.assertIn(102, predictions)
            self.assertGreater(result["confidence"], 0)

    def test_mefkt_predictor_should_support_question_online_runtime(self):
        """Question-online runtime metadata should load and predict through the rebuilt course graph path."""
        import json

        import torch

        from ai_services.services.mefkt.inference import (
            CourseQuestionRuntimeBundle,
            MEFKTPredictor,
        )
        from models.MEFKT.model import (
            NODE_FEATURE_SCHEMA,
            QUESTION_TYPE_VOCAB,
            RELATION_STAT_SCHEMA,
            GraphContrastiveEncoder,
            LinearAlignmentFusion,
            MEFKTSequenceModel,
            MultiAttributeEncoder,
        )

        with TemporaryDirectory() as temp_dir:
            temp_path = Path(temp_dir)
            model_path = temp_path / "mefkt_question_online.pt"
            meta_path = temp_path / "mefkt_question_online.meta.json"
            feature_dim = len(NODE_FEATURE_SCHEMA)
            relation_dim = len(RELATION_STAT_SCHEMA)
            align_dim = 8
            hidden_dim = 8
            num_heads = 2
            head_dim = 4
            type_count = max(QUESTION_TYPE_VOCAB.values()) + 1

            graph_encoder = GraphContrastiveEncoder(feature_dim, hidden_dim, align_dim)
            attribute_encoder = MultiAttributeEncoder(
                feature_dim,
                type_count,
                align_dim,
                relation_dim=relation_dim,
            )
            fusion_layer = LinearAlignmentFusion(align_dim, align_dim, align_dim)
            sequence_model = MEFKTSequenceModel(
                item_count=2,
                item_embedding_dim=align_dim * 2,
                num_heads=num_heads,
                head_dim=head_dim,
            )

            metadata = {
                "model_name": "MEFKT",
                "runtime_schema": "question_online_v1",
                "training_mode": "public_pretrain_question_online",
                "training_dataset": "assist2017",
                "item_count": 2,
                "item_ids": [201, 202],
                "item_names": ["题目A", "题目B"],
                "feature_dim": feature_dim,
                "relation_dim": relation_dim,
                "embedding_dim": align_dim * 2,
                "num_heads": num_heads,
                "head_dim": head_dim,
                "hidden_dim": hidden_dim,
                "align_dim": align_dim,
                "type_mapping": QUESTION_TYPE_VOCAB,
                "paper_title": "融合多视角习题表征与遗忘机制的深度知识追踪",
                "paper_doi": "10.11896/jsjkx.250700092",
            }
            torch.save(
                {
                    "state_dict": sequence_model.state_dict(),
                    "sequence_state_dict": sequence_model.state_dict(),
                    "graph_state_dict": graph_encoder.state_dict(),
                    "attribute_state_dict": attribute_encoder.state_dict(),
                    "fusion_state_dict": fusion_layer.state_dict(),
                    "metadata": metadata,
                },
                model_path,
            )
            meta_path.write_text(
                json.dumps(metadata, ensure_ascii=False),
                encoding="utf-8",
            )

            runtime_bundle = CourseQuestionRuntimeBundle(
                question_ids=[201, 202],
                question_id_to_index={201: 0, 202: 1},
                question_to_points={201: [301], 202: [302]},
                point_to_question_indices={301: [0], 302: [1]},
                representative_question_index={301: 0, 302: 1},
                node_feature_matrix=torch.full(
                    (2, feature_dim), 0.25, dtype=torch.float32
                ),
                relation_stats_matrix=torch.full(
                    (2, relation_dim), 0.5, dtype=torch.float32
                ),
                adjacency_matrix=torch.tensor(
                    [[0.0, 1.0], [1.0, 0.0]], dtype=torch.float32
                ),
                difficulty_vector=torch.tensor([0.3, 0.6], dtype=torch.float32),
                response_time_vector=torch.tensor([0.4, 0.7], dtype=torch.float32),
                exercise_type_vector=torch.tensor([1, 1], dtype=torch.long),
            )

            predictor = MEFKTPredictor()
            self.assertTrue(predictor.load_model(str(model_path), str(meta_path)))
            self.assertEqual(predictor.get_info()["runtime_mode"], "question_online")

            with patch.object(
                predictor,
                "_build_course_runtime_bundle",
                return_value=runtime_bundle,
            ):
                result = predictor.predict(
                    answer_history=[
                        {
                            "question_id": 201,
                            "knowledge_point_id": 301,
                            "correct": 1,
                            "timestamp": "2026-04-01T08:00:00",
                        },
                        {
                            "question_id": 202,
                            "knowledge_point_id": 302,
                            "correct": 0,
                            "timestamp": "2026-04-02T08:00:00",
                        },
                    ],
                    knowledge_point_ids=[301, 302],
                    course_id=999,
                )

            # 显式收窄预测映射，避免测试断言触发容器类型误报。
            predictions = cast(dict[int, float], result["predictions"])
            self.assertEqual(result["model_type"], "mefkt_question_online")
            self.assertIn(301, predictions)
            self.assertIn(302, predictions)
            self.assertTrue(result["question_predictions"])
            self.assertGreater(result["confidence"], 0)

    def test_mefkt_perceived_distance_should_increase_with_longer_gap(self):
        """Longer time gaps should lead to larger forgetting-aware perceived distance."""
        import torch

        from models.MEFKT.model import MEFKTSequenceModel

        model = MEFKTSequenceModel(
            item_count=2,
            item_embedding_dim=8,
            num_heads=1,
            head_dim=4,
        )

        short_distance = model._perceived_distance(
            history_time_gap=torch.tensor([1.0, 1.0], dtype=torch.float32),
            relevance_score=torch.tensor([[0.5], [0.5]], dtype=torch.float32),
        )
        long_distance = model._perceived_distance(
            history_time_gap=torch.tensor([1.0, 12.0], dtype=torch.float32),
            relevance_score=torch.tensor([[0.5], [0.5]], dtype=torch.float32),
        )
        self.assertGreater(float(long_distance[0, 0]), float(short_distance[0, 0]))


class KTServiceRegressionTests(SimpleTestCase):
    """Cover KT fallback and empty-history regression scenarios."""

    def tearDown(self) -> None:
        """清理 KT 短缓存，避免测试间共享 LocMem 状态。"""
        from django.core.cache import cache

        cache.clear()
        super().tearDown()

    def test_predict_mastery_should_degrade_gracefully_on_model_name_error(self):
        """Recoverable NameError exceptions from model runtimes should fall back to builtin stats."""
        from ai_services.services.kt.service import KnowledgeTracingService

        service = KnowledgeTracingService(
            enabled_models=["mefkt"],
            prediction_mode="single",
        )

        with patch.object(
            service,
            "_predict_with_mefkt",
            side_effect=NameError("Tensor is not defined"),
        ):
            result = service.predict_mastery(
                user_id=7,
                course_id=3,
                answer_history=[
                    {
                        "knowledge_point_id": 101,
                        "correct": 1,
                    }
                ],
                knowledge_points=[101],
            )

        predictions = cast(dict[int, float], result["predictions"])
        self.assertEqual(result["model_type"], "builtin")
        self.assertIn(101, predictions)
        self.assertEqual(result["answer_count"], 1)

    def test_batch_predict_should_cache_same_user_course_payload(self):
        """相同 user/course/input 的 batch 预测应在 5 分钟窗口复用缓存。"""
        from ai_services.services.kt.service import KnowledgeTracingService

        service = KnowledgeTracingService(enabled_models=[], prediction_mode="single")
        payload = {
            "user_id": 7,
            "course_id": 12,
            "answer_history": [{"question_id": 1, "knowledge_point_id": 301, "correct": 1}],
            "knowledge_points": [301],
        }

        with patch.object(
            service,
            "predict_mastery",
            return_value={"predictions": {301: 0.72}, "model_type": "builtin"},
        ) as mocked_predict:
            first = service.batch_predict([payload])
            second = service.batch_predict([payload])

        mocked_predict.assert_called_once()
        self.assertEqual(first[0]["predictions"], {301: 0.72})
        self.assertEqual(second[0]["predictions"], {301: 0.72})
        self.assertEqual(second[0]["user_id"], 7)

    def test_batch_predict_cache_should_invalidate_by_user_course(self):
        """答题提交后清理 user/course 索引应让后续 batch 重新预测。"""
        from ai_services.services.kt.cache import invalidate_kt_prediction_cache
        from ai_services.services.kt.service import KnowledgeTracingService

        service = KnowledgeTracingService(enabled_models=[], prediction_mode="single")
        payload = {
            "user_id": 8,
            "course_id": 12,
            "answer_history": [{"question_id": 2, "knowledge_point_id": 302, "correct": 0}],
            "knowledge_points": [302],
        }

        with patch.object(
            service,
            "predict_mastery",
            side_effect=[
                {"predictions": {302: 0.31}, "model_type": "builtin"},
                {"predictions": {302: 0.64}, "model_type": "builtin"},
            ],
        ) as mocked_predict:
            first = service.batch_predict([payload])
            invalidate_kt_prediction_cache(user_id=8, course_id=12)
            second = service.batch_predict([payload])

        self.assertEqual(mocked_predict.call_count, 2)
        self.assertEqual(first[0]["predictions"], {302: 0.31})
        self.assertEqual(second[0]["predictions"], {302: 0.64})

    def test_batch_predict_cache_should_distinguish_empty_points_from_missing_points(self):
        """缓存 key 应区分空目标列表和未传目标列表，避免空历史结果串用。"""
        from ai_services.services.kt.service import KnowledgeTracingService

        service = KnowledgeTracingService(enabled_models=[], prediction_mode="single")
        empty_points_payload = {
            "user_id": 9,
            "course_id": 12,
            "answer_history": [],
            "knowledge_points": [],
        }
        missing_points_payload = {
            "user_id": 9,
            "course_id": 12,
            "answer_history": [],
        }

        with patch.object(
            service,
            "predict_mastery",
            side_effect=[
                {"predictions": {}, "model_type": "default"},
                {"predictions": {401: 0.4}, "model_type": "default"},
            ],
        ) as mocked_predict:
            first = service.batch_predict([empty_points_payload])
            second = service.batch_predict([missing_points_payload])

        self.assertEqual(mocked_predict.call_count, 2)
        self.assertEqual(first[0]["predictions"], {})
        self.assertEqual(second[0]["predictions"], {401: 0.4})

    def test_kt_batch_predict_api_should_reject_over_limit_payload(self):
        """批量 KT 接口应在超过上限时直接返回 400。"""
        from types import SimpleNamespace

        from rest_framework.test import APIRequestFactory, force_authenticate

        from ai_services.api.kt import kt_batch_predict
        from ai_services.services.kt.cache import KT_BATCH_MAX_USERS

        user = SimpleNamespace(id=1, role="teacher", is_authenticated=True)
        factory = APIRequestFactory()
        request = factory.post(
            "/api/ai/kt/batch-predict",
            {"user_histories": [{}] * (KT_BATCH_MAX_USERS + 1)},
            format="json",
        )
        force_authenticate(request, user=user)

        response = kt_batch_predict(request)

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data["error"]["type"], "KT_BATCH_LIMIT_EXCEEDED")

    def test_predict_mastery_should_return_course_defaults_without_history(self):
        """Empty-history predictions should expand to course knowledge points instead of returning an empty map."""
        from ai_services.services.kt.service import KnowledgeTracingService

        service = KnowledgeTracingService()

        with patch.object(
            service,
            "_load_course_knowledge_point_ids",
            return_value=[301, 302, 303],
        ) as mocked_loader:
            result = service.predict_mastery(
                user_id=9,
                course_id=12,
                answer_history=[],
            )

        mocked_loader.assert_called_once_with(12)
        self.assertEqual(
            result["predictions"],
            {
                301: INITIAL_MASTERY_PRIOR_MEAN,
                302: INITIAL_MASTERY_PRIOR_MEAN,
                303: INITIAL_MASTERY_PRIOR_MEAN,
            },
        )
        self.assertEqual(result["model_type"], "default")
        self.assertEqual(result["answer_count"], 0)
        self.assertIn("未观测掌握度基线", result["analysis"])

    def test_builtin_prediction_should_not_collapse_small_samples_to_old_spikes(self):
        """Builtin fallback should use the shared initial-assessment baseline for small samples."""
        from ai_services.services.kt.service import KnowledgeTracingService

        service = KnowledgeTracingService(enabled_models=[], prediction_mode="single")

        result = service.predict_mastery(
            user_id=11,
            course_id=12,
            answer_history=[
                {"question_id": 1, "knowledge_point_id": 401, "correct": 0},
                {"question_id": 2, "knowledge_point_id": 402, "correct": 1},
            ],
            knowledge_points=[401, 402, 403],
        )

        predictions = cast(dict[int, float], result["predictions"])
        self.assertNotIn(round(predictions[401], 2), {0.25, 0.30, 0.50})
        self.assertGreater(predictions[402], 0.5)
        self.assertEqual(predictions[403], INITIAL_MASTERY_PRIOR_MEAN)
        self.assertEqual(result["model_type"], "builtin")

    def test_builtin_prediction_should_count_multi_point_question_once_per_point(self):
        """一题多知识点记录应在统计回退中覆盖所有关联知识点。"""
        from ai_services.services.kt.service import KnowledgeTracingService

        service = KnowledgeTracingService(enabled_models=[], prediction_mode="single")

        result = service.predict_mastery(
            user_id=12,
            course_id=12,
            answer_history=[
                {
                    "question_id": 1,
                    "knowledge_point_id": 501,
                    "knowledge_point_ids": [501, 502],
                    "correct": 1,
                }
            ],
            knowledge_points=[501, 502, 503],
        )

        predictions = cast(dict[int, float], result["predictions"])
        self.assertGreater(predictions[501], 0.5)
        self.assertEqual(predictions[502], predictions[501])
        self.assertEqual(predictions[503], INITIAL_MASTERY_PRIOR_MEAN)
        self.assertEqual(result["knowledge_point_count"], 2)

    def test_compact_answer_history_should_merge_adjacent_expanded_point_rows(self):
        """同一次作答被按知识点展开时，应折叠成单条题目级历史。"""
        history = compact_answer_history(
            [
                {"question_id": 11, "knowledge_point_id": 601, "correct": 1},
                {"question_id": 11, "knowledge_point_id": 602, "correct": 1},
                {"question_id": 12, "knowledge_point_id": 603, "correct": 0},
            ]
        )

        self.assertEqual(len(history), 2)
        self.assertEqual(history[0]["question_id"], 11)
        self.assertEqual(history[0]["knowledge_point_ids"], [601, 602])

    def test_compact_answer_history_should_keep_repeated_attempts(self):
        """同一题的多次作答应保留为多条时序交互。"""
        history = compact_answer_history(
            [
                {
                    "question_id": 11,
                    "knowledge_point_id": 601,
                    "correct": 0,
                    "timestamp": "2026-01-01T10:00:00",
                },
                {
                    "question_id": 11,
                    "knowledge_point_id": 601,
                    "correct": 1,
                    "timestamp": "2026-01-02T10:00:00",
                },
            ]
        )

        self.assertEqual(len(history), 2)
        self.assertEqual([item["correct"] for item in history], [0, 1])

    def test_mefkt_detection_should_accept_real_mefkt_inside_fusion_only(self):
        """Fusion wrapper should still be recognized when every child result is real MEFKT."""
        self.assertTrue(
            is_mefkt_prediction(
                {
                    "model_type": "fusion",
                    "model_results": {
                        "mefkt": {"model_type": "mefkt_question_online"},
                    },
                }
            )
        )
        self.assertFalse(
            is_mefkt_prediction(
                {
                    "model_type": "fusion",
                    "model_results": {
                        "mefkt": {"model_type": "mefkt"},
                    },
                }
            )
        )


class KTSyntheticDataRealismTests(SimpleTestCase):
    """Validate that synthetic KT trajectories preserve expected structure."""

    def setUp(self):
        """Build a small prerequisite graph that is easy to reason about in tests."""
        self.kp_to_idx = {101: 0, 102: 1, 103: 2, 104: 3}
        self.prereqs = {
            102: [101],
            103: [102],
            104: [102],
        }
        self.metadata = {
            101: {
                "name": "基础概念",
                "order": 1,
                "level": 1,
                "chapter": "第一章",
                "cognitive_dimension": "remember",
                "category": "factual",
                "tags": ["重点"],
                "question_stats": {"total": 4, "easy": 3, "medium": 1, "hard": 0},
            },
            102: {
                "name": "核心应用",
                "order": 2,
                "level": 2,
                "chapter": "第一章",
                "cognitive_dimension": "apply",
                "category": "conceptual",
                "tags": ["重点", "考点"],
                "question_stats": {"total": 5, "easy": 1, "medium": 3, "hard": 1},
            },
            103: {
                "name": "综合分析",
                "order": 3,
                "level": 3,
                "chapter": "第二章",
                "cognitive_dimension": "analyze",
                "category": "procedural",
                "tags": ["难点", "考点"],
                "question_stats": {"total": 6, "easy": 0, "medium": 3, "hard": 3},
            },
            104: {
                "name": "综合练习",
                "order": 4,
                "level": 2,
                "chapter": "第二章",
                "cognitive_dimension": "apply",
                "category": "procedural",
                "tags": ["重点"],
                "question_stats": {"total": 4, "easy": 1, "medium": 2, "hard": 1},
            },
        }

    def _profile(self, *, base_ability, archetype="steady"):
        """Return a deterministic learner profile for sequence simulation checks."""
        return {
            "archetype": archetype,
            "base_ability": base_ability,
            "learning_rate": 0.08,
            "forgetting_rate": 0.02,
            "slip_rate": 0.03,
            "guess_rate": 0.02,
            "review_bias": 0.42,
            "focus_bias": 0.62,
            "fatigue_sensitivity": 0.06,
            "persistence": 0.66,
            "session_span": 8,
        }

    def test_kp_profile_should_reflect_prerequisite_depth_and_item_difficulty(self):
        """Harder downstream points should receive higher synthesized difficulty."""
        profiles, _ = _build_kp_profiles(self.kp_to_idx, self.prereqs, self.metadata)

        self.assertLess(profiles[101]["difficulty"], profiles[102]["difficulty"])
        self.assertLess(profiles[102]["difficulty"], profiles[103]["difficulty"])
        self.assertGreater(profiles[103]["difficulty"], profiles[104]["difficulty"])

    def test_simulated_sequences_should_show_ability_gap_and_revisits(self):
        """Lower-ability learners should revisit more and score worse overall."""
        profiles, children_map = _build_kp_profiles(
            self.kp_to_idx, self.prereqs, self.metadata
        )

        low_result = _simulate_student_sequence(
            kp_to_idx=self.kp_to_idx,
            kp_profiles=profiles,
            children_map=children_map,
            rng=Random(7),
            seq_len=72,
            student_profile=self._profile(base_ability=0.28, archetype="struggling"),
        )
        high_result = _simulate_student_sequence(
            kp_to_idx=self.kp_to_idx,
            kp_profiles=profiles,
            children_map=children_map,
            rng=Random(7),
            seq_len=72,
            student_profile=self._profile(base_ability=0.76, archetype="advanced"),
        )

        self.assertGreater(high_result["accuracy"], low_result["accuracy"] + 0.08)
        self.assertGreater(low_result["revisit_ratio"], 0.2)
        self.assertGreaterEqual(high_result["sessions"], 2)
        self.assertGreaterEqual(len(set(high_result["kp_indices"])), 3)
