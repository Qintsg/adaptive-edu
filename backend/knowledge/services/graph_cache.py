#!/user/bin/env python
# -*- coding: UTF-8 -*-
'''
课程知识图谱结构缓存服务。
@Project : adaptive-edu
@File : graph_cache.py
@Author : Qintsg
@Date : 2026-06-18 00:00
'''

from __future__ import annotations

import copy
import logging
from collections.abc import Iterable, Mapping

from django.core.cache import cache

from common.neo4j.service import neo4j_service


logger = logging.getLogger(__name__)

KNOWLEDGE_MAP_CACHE_TTL_SECONDS = 10 * 60


def course_knowledge_map_cache_key(*, course_id: int, published_only: bool) -> str:
    """
    构造课程知识图谱结构缓存键。

    :param course_id: 课程 ID。
    :param published_only: 是否只读取已发布知识点。
    :return: Django cache 使用的缓存键。
    """
    published_flag = "published" if published_only else "all"
    return f"knowledge:course-map:{course_id}:{published_flag}:v1"


def get_cached_course_knowledge_map(
    *,
    course_id: int,
    published_only: bool = True,
) -> Mapping[str, object]:
    """
    读取课程 Neo4j 图谱结构，命中缓存时仍先验证 Neo4j 当前可用。

    :param course_id: 课程 ID。
    :param published_only: 是否只读取已发布知识点。
    :return: Neo4j 图谱结构数据。
    :raises Neo4jUnavailableError: Neo4j 未配置、连接失败或服务不可用。
    """
    cache_key = course_knowledge_map_cache_key(
        course_id=course_id,
        published_only=published_only,
    )
    cached_payload = cache.get(cache_key)
    if isinstance(cached_payload, Mapping):
        neo4j_service.verify_live_connection("knowledge_map_cache_hit")
        logger.info("课程知识图谱结构缓存命中: course=%s", course_id)
        return copy.deepcopy(cached_payload)

    neo4j_data = neo4j_service.get_knowledge_map(
        course_id,
        published_only=published_only,
    )
    cache.set(
        cache_key,
        copy.deepcopy(neo4j_data),
        timeout=KNOWLEDGE_MAP_CACHE_TTL_SECONDS,
    )
    logger.info(
        "课程知识图谱结构缓存写入: course=%s ttl=%ss",
        course_id,
        KNOWLEDGE_MAP_CACHE_TTL_SECONDS,
    )
    return neo4j_data


def invalidate_course_knowledge_map_cache(course_id: int) -> None:
    """
    失效单门课程的知识图谱结构缓存。

    :param course_id: 课程 ID。
    :return: None。
    """
    for published_only in (True, False):
        cache.delete(
            course_knowledge_map_cache_key(
                course_id=course_id,
                published_only=published_only,
            )
        )
    logger.info("课程知识图谱结构缓存已失效: course=%s", course_id)


def invalidate_courses_knowledge_map_cache(course_ids: Iterable[int]) -> None:
    """
    批量失效课程知识图谱结构缓存。

    :param course_ids: 课程 ID 集合。
    :return: None。
    """
    for course_id in sorted({int(item) for item in course_ids if item}):
        invalidate_course_knowledge_map_cache(course_id)
