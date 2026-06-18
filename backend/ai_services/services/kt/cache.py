#!/user/bin/env python
# -*- coding: UTF-8 -*-
'''
KT 批量预测短缓存工具。
@Project : adaptive-edu
@File : cache.py
@Author : Qintsg
@Date : 2026-06-18 00:00
'''

from __future__ import annotations

import hashlib
import json
from collections.abc import Iterable, Mapping
from typing import Any

from django.core.cache import cache


KT_BATCH_MAX_USERS = 200
KT_BATCH_CACHE_TTL_SECONDS = 300
KT_BATCH_CACHE_KEY_LIMIT = 80
KT_BATCH_CACHE_VERSION = "v1"


def _stable_json(value: object) -> str:
    """
    将缓存输入规整为稳定 JSON。
    :param value: 原始输入。
    :return: 稳定 JSON 文本。
    """
    return json.dumps(
        value,
        ensure_ascii=False,
        sort_keys=True,
        default=str,
        separators=(",", ":"),
    )


def build_kt_prediction_cache_key(
    *,
    user_id: int,
    course_id: int,
    answer_history: list[dict[str, Any]],
    knowledge_points: list[int] | None,
    service_signature: Mapping[str, object],
) -> str:
    """
    构造单个用户课程 KT 批量预测缓存 key。

    :param user_id: 用户 ID。
    :param course_id: 课程 ID。
    :param answer_history: 本次请求传入的答题历史。
    :param knowledge_points: 本次请求传入的预测目标知识点。
    :param service_signature: KT 服务模式签名。
    :return: Django cache key。
    """
    payload = {
        "version": KT_BATCH_CACHE_VERSION,
        "user_id": user_id,
        "course_id": course_id,
        "answer_history": answer_history,
        "knowledge_points": knowledge_points or [],
        "service": dict(service_signature),
    }
    digest = hashlib.sha256(_stable_json(payload).encode("utf-8")).hexdigest()
    return f"kt:batch:{KT_BATCH_CACHE_VERSION}:{user_id}:{course_id}:{digest}"


def kt_prediction_index_key(*, user_id: int, course_id: int) -> str:
    """
    构造 user+course 维度缓存索引 key。
    :param user_id: 用户 ID。
    :param course_id: 课程 ID。
    :return: Django cache key。
    """
    return f"kt:batch:index:{KT_BATCH_CACHE_VERSION}:{user_id}:{course_id}"


def get_cached_kt_prediction(cache_key: str) -> dict[str, Any] | None:
    """
    读取单条 KT 预测缓存。
    :param cache_key: 缓存 key。
    :return: 缓存命中时返回预测结果副本。
    """
    cached = cache.get(cache_key)
    return dict(cached) if isinstance(cached, dict) else None


def set_cached_kt_prediction(
    *,
    cache_key: str,
    user_id: int,
    course_id: int,
    result: Mapping[str, Any],
) -> None:
    """
    写入单条 KT 预测缓存并记录 user+course 索引。

    :param cache_key: 缓存 key。
    :param user_id: 用户 ID。
    :param course_id: 课程 ID。
    :param result: 预测结果。
    :return: None。
    """
    cache.set(cache_key, dict(result), KT_BATCH_CACHE_TTL_SECONDS)
    index_key = kt_prediction_index_key(user_id=user_id, course_id=course_id)
    known_keys = cache.get(index_key)
    if not isinstance(known_keys, list):
        known_keys = []
    if cache_key not in known_keys:
        known_keys.append(cache_key)
    cache.set(
        index_key,
        known_keys[-KT_BATCH_CACHE_KEY_LIMIT:],
        KT_BATCH_CACHE_TTL_SECONDS,
    )


def invalidate_kt_prediction_cache(*, user_id: int, course_id: int) -> None:
    """
    清理指定 user+course 的 KT 批量预测缓存。

    :param user_id: 用户 ID。
    :param course_id: 课程 ID。
    :return: None。
    """
    if not user_id or not course_id:
        return
    index_key = kt_prediction_index_key(user_id=user_id, course_id=course_id)
    known_keys = cache.get(index_key)
    delete_keys = [index_key]
    if isinstance(known_keys, list):
        delete_keys.extend(str(item) for item in known_keys)
    cache.delete_many(delete_keys)


def invalidate_kt_prediction_cache_for_histories(histories: Iterable[object]) -> None:
    """
    根据 AnswerHistory 对象集合清理相关 KT 缓存。

    :param histories: 已写入或即将写入的答题历史对象。
    :return: None。
    """
    pairs: set[tuple[int, int]] = set()
    for history in histories:
        user_id = int(getattr(history, "user_id", 0) or 0)
        course_id = int(getattr(history, "course_id", 0) or 0)
        if user_id and course_id:
            pairs.add((user_id, course_id))
    for user_id, course_id in pairs:
        invalidate_kt_prediction_cache(user_id=user_id, course_id=course_id)


__all__ = [
    "KT_BATCH_CACHE_TTL_SECONDS",
    "KT_BATCH_MAX_USERS",
    "build_kt_prediction_cache_key",
    "get_cached_kt_prediction",
    "invalidate_kt_prediction_cache",
    "invalidate_kt_prediction_cache_for_histories",
    "set_cached_kt_prediction",
]
