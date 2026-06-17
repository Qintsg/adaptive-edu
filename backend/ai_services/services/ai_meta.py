#!/user/bin/env python
# -*- coding: UTF-8 -*-
'''
AI 输出透明化元信息工具。
@Project : adaptive-edu
@File : ai_meta.py
@Author : Qintsg
@Date : 2026-06-17 00:00
'''

from __future__ import annotations

from collections.abc import Iterable
from typing import Any

from django.utils import timezone

AI_META_FIELD = "ai_meta"

DEGRADE_REASON_LABELS = {
    "no_llm_key": "未配置 LLM Key，使用模板兜底",
    "llm_parse_error": "模型输出不可解析，使用模板兜底",
    "llm_call_error": "模型调用失败，使用模板兜底",
    "rag_miss": "未命中足够课程证据",
    "kt_fallback": "掌握度来自统计估计",
    "http_fallback": "WebSocket 传输失败，使用 HTTP 任务通道",
}


def build_ai_meta(
    *,
    degraded: bool = False,
    degrade_reason: str = "",
    source_count: int = 0,
    generated_at: str | None = None,
    note: str = "",
) -> dict[str, Any]:
    """
    构造统一 AI 透明化元信息。

    :param degraded: 是否发生降级。
    :param degrade_reason: 稳定降级原因。
    :param source_count: 本次输出使用的证据数量。
    :param generated_at: 生成时间，缺省为当前时间。
    :param note: 可选人话说明。
    :return: ai_meta 字典。
    """
    normalized_reason = str(degrade_reason or "").strip()
    return {
        "degraded": bool(degraded),
        "degrade_reason": normalized_reason,
        "source_count": max(0, int(source_count or 0)),
        "generated_at": generated_at or timezone.now().isoformat(),
        "label": _resolve_label(normalized_reason, bool(degraded), note),
    }


def attach_ai_meta(
    payload: dict[str, Any],
    *,
    degraded: bool = False,
    degrade_reason: str = "",
    source_count: int | None = None,
    note: str = "",
) -> dict[str, Any]:
    """
    在响应 payload 上附加 ai_meta，不覆盖既有业务字段。

    :param payload: 原业务响应。
    :param degraded: 是否发生降级。
    :param degrade_reason: 稳定降级原因。
    :param source_count: 来源数量，None 时从 sources 自动推导。
    :param note: 可选说明。
    :return: 带 ai_meta 的响应副本。
    """
    normalized_payload = dict(payload or {})
    if source_count is None:
        source_count = count_sources(normalized_payload.get("sources"))
    existing_meta = normalize_ai_meta(normalized_payload.get(AI_META_FIELD))
    computed_meta = build_ai_meta(
        degraded=degraded or existing_meta.get("degraded", False),
        degrade_reason=degrade_reason or str(existing_meta.get("degrade_reason") or ""),
        source_count=source_count,
        generated_at=str(existing_meta.get("generated_at") or "") or None,
        note=note or str(existing_meta.get("label") or ""),
    )
    normalized_payload[AI_META_FIELD] = computed_meta
    return normalized_payload


def attach_degraded_ai_meta(
    payload: dict[str, Any],
    *,
    reason: str,
    source_count: int | None = None,
    note: str = "",
) -> dict[str, Any]:
    """
    给降级响应附加 ai_meta。

    :param payload: 原业务响应。
    :param reason: 降级原因。
    :param source_count: 来源数量。
    :param note: 可选说明。
    :return: 带降级元信息的响应副本。
    """
    return attach_ai_meta(
        payload,
        degraded=True,
        degrade_reason=reason,
        source_count=source_count,
        note=note,
    )


def normalize_ai_meta(value: object) -> dict[str, Any]:
    """
    规整外部传入的 ai_meta。

    :param value: 待规整值。
    :return: ai_meta 字典。
    """
    if not isinstance(value, dict):
        return {}
    return {
        "degraded": bool(value.get("degraded", False)),
        "degrade_reason": str(value.get("degrade_reason") or "").strip(),
        "source_count": max(0, int(value.get("source_count") or 0)),
        "generated_at": str(value.get("generated_at") or "").strip(),
        "label": str(value.get("label") or "").strip(),
    }


def count_sources(sources: object) -> int:
    """
    统计 AI 输出来源数量。

    :param sources: sources 字段。
    :return: 来源数量。
    """
    if isinstance(sources, dict):
        return len(sources)
    if isinstance(sources, Iterable) and not isinstance(sources, (str, bytes)):
        return len(list(sources))
    return 0


def _resolve_label(reason: str, degraded: bool, note: str) -> str:
    """
    生成前端可直接展示的人话标签。

    :param reason: 降级原因。
    :param degraded: 是否降级。
    :param note: 调用方提示。
    :return: 标签。
    """
    if note:
        return note
    if reason in DEGRADE_REASON_LABELS:
        return DEGRADE_REASON_LABELS[reason]
    return "AI 输出已标注来源" if not degraded else "AI 输出发生降级"


__all__ = [
    "AI_META_FIELD",
    "attach_ai_meta",
    "attach_degraded_ai_meta",
    "build_ai_meta",
    "count_sources",
    "normalize_ai_meta",
]
