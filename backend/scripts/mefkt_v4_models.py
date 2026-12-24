#!/user/bin/env python
# -*- coding: UTF-8 -*-
"""MEFKT v4 实验模型：题目条件化的知识读取，保留既有推理接口。
@Project : adaptive-edu
@File : mefkt_v4_models.py
@Author : Qintsg
@Date : 2026-09-08
"""

import math
from dataclasses import dataclass

import torch
from torch import Tensor, nn
from torch.nn import functional
from mefkt_model_config import MEFKTConfig
from mefkt_models import SequenceState
from mefkt_v3_models import (
    IRTPredictionHead,
    MEFKTLiteV3,
    MEFKTV3,
    SkillAwareStateTracker,
)


class DualTimescaleCell(nn.Module):
    """相同输入驱动长期缓慢更新和短期快速更新，保持总状态维度不变。"""

    def __init__(self, dimension: int) -> None:
        """将固定容量的 skill 状态等分为长期和短期两路。"""
        super().__init__()
        self.long_cell = nn.GRUCell(dimension, dimension // 2)
        self.short_cell = nn.GRUCell(dimension, dimension // 2)
        self.consolidation = nn.Linear(dimension, dimension // 2)

    def forward(self, inputs: Tensor, memory: Tensor) -> Tensor:
        """仅由当前作答后的交互更新关联 skill。"""
        long, short = memory.chunk(2, dim=-1)
        rate = 0.05 + 0.20 * torch.sigmoid(self.consolidation(inputs))
        long = long + rate * (self.long_cell(inputs, long) - long)
        short = self.short_cell(inputs, short)
        return torch.cat([long, short], dim=-1)


class QuerySkillTracker(SkillAwareStateTracker):
    """以题目为 query，保留相关 skill 聚合和薄弱 skill 两路证据。"""

    def __init__(self, config: MEFKTConfig, skill_slots: int) -> None:
        """初始化题目 query、知识 key 和可学习的薄弱度投影。"""
        super().__init__(config, skill_slots)
        if config.skill_memory_dim < 2 or config.skill_memory_dim % 2:
            raise ValueError("v4 skill_memory_dim 必须为正偶数")
        if config.skill_time_decay:
            self.memory_cell = DualTimescaleCell(config.skill_memory_dim)
            self.long_log_rate = nn.Parameter(
                torch.full((config.skill_memory_dim // 2,), -6.0)
            )
            self.extra_short_log_rate = nn.Parameter(
                torch.full((config.skill_memory_dim // 2,), -1.0)
            )
        if config.conditional_skill_read:
            self.query = nn.Linear(
                config.item_view_dim, config.skill_memory_dim, bias=False
            )
            self.key = nn.Linear(
                config.skill_memory_dim, config.skill_memory_dim, bias=False
            )
            self.mastery_score = nn.Linear(config.skill_memory_dim, 1, bias=False)

    @property
    def feature_dim(self) -> int:
        """返回两路知识表示加七维在线统计的维度。"""
        return 2 * self.config.skill_memory_dim + self.config.online_feature_dim

    def decay_memory(self, memory: Tensor, age_hours: Tensor) -> Tensor:
        """惰性衰减到长期/短期零先验；读取不写回，也不重复累计间隔。"""
        if not self.config.skill_time_decay:
            return memory
        long_rate = functional.softplus(self.long_log_rate)
        short_rate = long_rate + functional.softplus(self.extra_short_log_rate)
        rates = torch.cat([long_rate, short_rate])
        retention = torch.exp(
            -torch.log1p(age_hours.float().clamp_min(0)).unsqueeze(-1) * rates
        )
        return memory * retention.to(memory.dtype)

    def _knowledge_features(
        self,
        memory: Tensor,
        attempts: Tensor,
        successes: Tensor,
        last_seen: Tensor,
        current_elapsed: Tensor,
        positive_streak: Tensor,
        negative_streak: Tensor,
        session_steps: Tensor,
        last_items: Tensor,
        items: Tensor,
        skills: Tensor,
        item_view: Tensor | None = None,
    ) -> Tensor:
        """只读取作答前状态；未知题目不能因共享 -1 而误报重复题。"""
        numeric = super()._knowledge_features(
            memory,
            attempts,
            successes,
            last_seen,
            current_elapsed,
            positive_streak,
            negative_streak,
            session_steps,
            last_items,
            items,
            skills,
        )[..., -7:]
        numeric = torch.cat(
            [
                numeric[..., :-1],
                ((items >= 0) & (last_items == items)).float().unsqueeze(-1),
            ],
            dim=-1,
        )
        padded = torch.cat(
            [memory, memory.new_zeros(memory.size(0), 1, memory.size(-1))], dim=1
        )
        values = padded[
            torch.arange(memory.size(0), device=memory.device).unsqueeze(1), skills
        ]
        padded_seen = torch.cat(
            [last_seen, last_seen.new_zeros(last_seen.size(0), 1)], dim=1
        )
        seen = padded_seen[
            torch.arange(memory.size(0), device=memory.device).unsqueeze(1), skills
        ]
        values = self.decay_memory(values, current_elapsed.unsqueeze(-1) - seen)
        mask = skills < self.skill_slots
        if not self.config.conditional_skill_read:
            pooled = (values * mask.unsqueeze(-1)).sum(1) / mask.sum(
                1, keepdim=True
            ).clamp_min(1)
            return torch.cat([pooled, pooled, numeric], dim=-1)
        if item_view is None:
            raise ValueError("v4 知识读取需要当前题目表示")
        scores = (self.query(item_view).unsqueeze(1) * self.key(values)).sum(-1)
        scores = scores / math.sqrt(self.config.skill_memory_dim)
        weights = self._masked_weights(scores, mask)
        weak_weights = self._masked_weights(
            -self.mastery_score(values).squeeze(-1), mask
        )
        pooled = (weights.unsqueeze(-1) * values).sum(1)
        weak = (weak_weights.unsqueeze(-1) * values).sum(1)
        return torch.cat([pooled, weak, numeric], dim=-1)

    @staticmethod
    def _masked_weights(scores: Tensor, mask: Tensor) -> Tensor:
        """无知识点时返回零权重，避免全 mask softmax 产生 NaN。"""
        weights = torch.softmax(scores.float().masked_fill(~mask, -1e9), dim=-1) * mask
        return (weights / weights.sum(-1, keepdim=True).clamp_min(1e-12)).to(
            scores.dtype
        )


@dataclass(frozen=True)
class V4IRTOutput:
    """概率 logit 和用于诊断的显式 IRT 分量。"""

    logits: Tensor
    ability: Tensor
    difficulty: Tensor
    residual: Tensor
    discrimination: Tensor


class ConditionalIRTHead(IRTPredictionHead):
    """题目条件化能力和有界正区分度；默认以单位区分度起步。"""

    def __init__(
        self, config: MEFKTConfig, knowledge_dim: int, subject_count: int
    ) -> None:
        """增加低秩能力交互，不增加 Transformer 层数。"""
        super().__init__(config, knowledge_dim, subject_count)
        if config.conditional_skill_read:
            self.ability_key = nn.Linear(
                config.state_dim + knowledge_dim, config.skill_memory_dim, bias=False
            )
            self.item_query = nn.Linear(
                config.item_view_dim, config.skill_memory_dim, bias=False
            )
        if config.item_discrimination:
            self.discrimination = nn.Linear(config.item_view_dim, 1)
            nn.init.zeros_(self.discrimination.weight)
            nn.init.constant_(self.discrimination.bias, -math.log(2.0))

    def forward(
        self,
        contexts: Tensor,
        item_views: Tensor,
        gap_views: Tensor,
        knowledge: Tensor,
        subjects: Tensor,
    ) -> V4IRTOutput:
        """构造正区分度乘能力差的 logit；残差幅度仍受 v3 上限约束。"""
        history = torch.cat([contexts, knowledge], dim=-1)
        ability = self.ability(history).squeeze(-1)
        if self.config.conditional_skill_read:
            interaction = (self.ability_key(history) * self.item_query(item_views)).sum(
                -1
            )
            ability = ability + 0.5 * torch.tanh(
                interaction / math.sqrt(self.config.skill_memory_dim)
            )
        difficulty = self.difficulty(item_views).squeeze(-1)
        discrimination = (
            0.5 + 1.5 * torch.sigmoid(self.discrimination(item_views).squeeze(-1))
            if self.config.item_discrimination
            else torch.ones_like(ability)
        )
        calibration = self.domain_calibration(subjects)
        scale = torch.exp(0.25 * torch.tanh(calibration[..., 0]))
        residual = self.residual(
            torch.cat([contexts, item_views, gap_views, knowledge], dim=-1)
        ).squeeze(-1)
        logits = scale * discrimination * (ability - difficulty) + calibration[..., 1]
        logits = logits + self.config.irt_residual_scale * residual
        return V4IRTOutput(logits, ability, difficulty, residual, discrimination)


class _V4Mixin:
    """在共享模型 seam 中替换 v4 知识读取和预测头。"""

    def __init__(
        self,
        item_count: int,
        item_features: Tensor,
        item_subjects: Tensor,
        item_skills: Tensor,
        subject_count: int,
        skill_count: int,
        config: MEFKTConfig,
    ) -> None:
        """创建版本独立的参数；不改变 v2/v3 checkpoint 结构。"""
        super().__init__(
            item_count,
            item_features,
            item_subjects,
            item_skills,
            subject_count,
            skill_count,
            config,
        )
        self.skill_tracker = QuerySkillTracker(
            config, skill_count + config.external_skill_slots
        )
        self.irt_head = ConditionalIRTHead(
            config, self.skill_tracker.feature_dim, subject_count
        )
        # v3 继承的旧预测头不参与 forward；v4 不保留无梯度参数。
        del self.prediction_head

    @staticmethod
    def _last_context(contexts: Tensor, valid: Tensor, fallback: Tensor) -> Tensor:
        """按真实有效位置取状态，支持左 padding 和中间空洞。"""
        if contexts.size(1) == 0:
            return fallback
        positions = torch.arange(contexts.size(1), device=contexts.device).expand_as(
            valid
        )
        last = positions.masked_fill(~valid, -1).amax(1)
        selected = contexts[
            torch.arange(contexts.size(0), device=contexts.device), last.clamp_min(0)
        ]
        return torch.where((last >= 0).unsqueeze(-1), selected, fallback)


class MEFKTLiteV4(_V4Mixin, MEFKTLiteV3):
    """显式启用的少核 CPU v4。"""


class MEFKTV4(_V4Mixin, MEFKTV3):
    """显式启用的 Full v4。"""

    def _contextualize(
        self,
        recurrent_states: Tensor,
        valid: Tensor,
        initial_state: SequenceState,
    ) -> tuple[Tensor, Tensor | None, Tensor | None]:
        """在训练和候选推理之间共享逐层缓存语义。"""
        from mefkt_v4_context import contextualize_stream

        return contextualize_stream(
            self.transformer,
            recurrent_states,
            valid,
            initial_state,
            self.config.memory_size,
        )
