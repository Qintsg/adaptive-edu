#!/user/bin/env python
# -*- coding: UTF-8 -*-
'''
课程 GraphRAG 索引状态与重建调度工具。
@Project : adaptive-edu
@File : rag_status.py
@Author : Qintsg
@Date : 2026-06-16 00:00
'''

from __future__ import annotations

import json
import logging
import threading
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from django.utils import timezone as django_timezone

from courses.models import Course
from knowledge.models import Resource
from platform_ai.rag.corpus import get_index_path, load_course_index
from tools.rag_index import refresh_rag_corpus


logger = logging.getLogger(__name__)
_BUILDING_COURSE_IDS: set[int] = set()
_BUILDING_LOCK = threading.Lock()


@dataclass(frozen=True)
class RagRebuildDispatchResult:
    """RAG 重建调度结果。"""

    accepted: bool
    status: dict[str, object]
    message: str


def build_course_rag_status(course_id: int) -> dict[str, object]:
    """
    构造课程 GraphRAG 索引状态。

    :param course_id: 课程 ID。
    :return: 前端可展示的索引状态。
    """
    index_path = get_index_path(course_id)
    payload = safe_load_course_index(course_id)
    indexed_at = resolve_indexed_at(index_path, payload)
    resource_rows = list(
        Resource.objects.filter(course_id=course_id, is_visible=True)
        .only("id", "title", "resource_type", "updated_at", "processing_status", "processing_message")
        .order_by("id")
    )
    documents = normalize_index_documents(payload)
    indexed_resource_ids = extract_indexed_resource_ids(documents)
    resource_statuses = [
        build_resource_rag_status(resource, indexed_resource_ids, indexed_at)
        for resource in resource_rows
    ]
    state, stale_reason = resolve_course_state(
        course_id=course_id,
        index_path=index_path,
        indexed_at=indexed_at,
        resource_rows=resource_rows,
        indexed_resource_ids=indexed_resource_ids,
    )
    artifact = payload.get("graph_rag_artifacts") if isinstance(payload, dict) else {}
    return {
        "course_id": course_id,
        "state": state,
        "indexed_at": indexed_at.isoformat() if indexed_at else None,
        "document_count": len(documents),
        "resource_count": len(resource_rows),
        "resource_indexed_count": len(indexed_resource_ids),
        "stale_reason": stale_reason,
        "index_path": str(index_path),
        "is_building": is_course_rag_building(course_id),
        "resources": resource_statuses,
        "artifacts": artifact if isinstance(artifact, dict) else {},
    }


def safe_load_course_index(course_id: int) -> dict[str, object]:
    """
    安全读取课程索引文件。

    :param course_id: 课程 ID。
    :return: 索引 payload；缺失或损坏时为空字典。
    """
    try:
        payload = load_course_index(course_id)
    except (OSError, json.JSONDecodeError, TypeError, ValueError) as error:
        logger.warning("读取课程 GraphRAG 索引失败: course=%s error=%s", course_id, error)
        return {}
    return payload if isinstance(payload, dict) else {}


def normalize_index_documents(payload: dict[str, object]) -> list[dict[str, object]]:
    """
    读取索引文档列表。

    :param payload: 索引 payload。
    :return: 文档对象列表。
    """
    documents = payload.get("documents")
    return [document for document in documents if isinstance(document, dict)] if isinstance(documents, list) else []


def resolve_indexed_at(index_path: Path, payload: dict[str, object]) -> datetime | None:
    """
    解析索引生成时间。

    :param index_path: 索引文件路径。
    :param payload: 索引 payload。
    :return: timezone-aware datetime 或 None。
    """
    generated_at = payload.get("generated_at")
    if isinstance(generated_at, str) and generated_at.strip():
        parsed = parse_iso_datetime(generated_at.strip())
        if parsed is not None:
            return parsed
    if index_path.exists():
        return datetime.fromtimestamp(index_path.stat().st_mtime, tz=timezone.utc)
    return None


def parse_iso_datetime(value: str) -> datetime | None:
    """
    解析 ISO 时间字符串。

    :param value: ISO 时间文本。
    :return: timezone-aware datetime 或 None。
    """
    try:
        normalized_value = value.replace("Z", "+00:00")
        parsed = datetime.fromisoformat(normalized_value)
    except ValueError:
        return None
    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def extract_indexed_resource_ids(documents: list[dict[str, object]]) -> set[int]:
    """
    从索引文档中提取已覆盖资源 ID。

    :param documents: 索引文档列表。
    :return: 资源 ID 集合。
    """
    resource_ids: set[int] = set()
    for document in documents:
        metadata = document.get("metadata")
        if not isinstance(metadata, dict):
            continue
        resource_id = metadata.get("resource_id")
        if resource_id in (None, ""):
            continue
        try:
            resource_ids.add(int(resource_id))
        except (TypeError, ValueError):
            continue
    return resource_ids


def build_resource_rag_status(
    resource: Resource,
    indexed_resource_ids: set[int],
    indexed_at: datetime | None,
) -> dict[str, object]:
    """
    构造单个资源的 RAG 状态。

    :param resource: 资源对象。
    :param indexed_resource_ids: 已索引资源 ID 集合。
    :param indexed_at: 课程索引时间。
    :return: 单资源状态。
    """
    resource_id = int(resource.id)
    updated_at = resource.updated_at
    if updated_at and django_timezone.is_naive(updated_at):
        updated_at = django_timezone.make_aware(updated_at, timezone=timezone.utc)
    if resource.processing_status == "failed":
        state = "failed"
        reason = resource.processing_message or "资源处理失败"
    elif resource.processing_status == "running":
        state = "building"
        reason = resource.processing_message or "资源处理中"
    elif resource_id not in indexed_resource_ids:
        state = "absent"
        reason = "资源尚未进入课程索引"
    elif indexed_at and updated_at and updated_at.astimezone(timezone.utc) > indexed_at:
        state = "stale"
        reason = "资源晚于索引更新时间"
    else:
        state = "indexed"
        reason = ""
    return {
        "resource_id": resource_id,
        "title": resource.title,
        "resource_type": resource.resource_type,
        "state": state,
        "reason": reason,
        "processing_status": resource.processing_status,
        "processing_message": resource.processing_message or "",
        "updated_at": resource.updated_at.isoformat() if resource.updated_at else None,
    }


def resolve_course_state(
    *,
    course_id: int,
    index_path: Path,
    indexed_at: datetime | None,
    resource_rows: list[Resource],
    indexed_resource_ids: set[int],
) -> tuple[str, str]:
    """
    根据索引产物和资源状态推导课程级状态。

    :param course_id: 课程 ID。
    :param index_path: 索引路径。
    :param indexed_at: 索引时间。
    :param resource_rows: 可见资源列表。
    :param indexed_resource_ids: 已索引资源 ID。
    :return: 状态与原因。
    """
    if is_course_rag_building(course_id):
        return "building", "课程索引正在重建"
    if any(resource.processing_status == "failed" for resource in resource_rows):
        return "failed", "存在处理失败资源"
    if not index_path.exists() or indexed_at is None:
        return "absent", "课程索引文件不存在"
    if any(resource.processing_status == "running" for resource in resource_rows):
        return "building", "存在处理中资源"
    if any(int(resource.id) not in indexed_resource_ids for resource in resource_rows):
        return "stale", "存在未进入索引的资源"
    if any(
        resource.updated_at
        and resource.updated_at.astimezone(timezone.utc) > indexed_at
        for resource in resource_rows
    ):
        return "stale", "资源更新时间晚于索引"
    return "indexed", ""


def dispatch_course_rag_rebuild(course_id: int) -> RagRebuildDispatchResult:
    """
    后台触发课程 GraphRAG 索引重建。

    :param course_id: 课程 ID。
    :return: 调度结果。
    """
    duplicate_rebuild = False
    with _BUILDING_LOCK:
        if course_id in _BUILDING_COURSE_IDS:
            duplicate_rebuild = True
        else:
            _BUILDING_COURSE_IDS.add(course_id)

    if duplicate_rebuild:
        return RagRebuildDispatchResult(
            accepted=False,
            status=build_course_rag_status(course_id),
            message="课程索引正在重建，请稍后查看",
        )

    thread = threading.Thread(
        target=run_course_rag_rebuild,
        args=(course_id,),
        name=f"course-rag-rebuild-{course_id}",
        daemon=True,
    )
    thread.start()
    return RagRebuildDispatchResult(
        accepted=True,
        status=build_course_rag_status(course_id),
        message="课程索引重建已开始",
    )


def run_course_rag_rebuild(course_id: int) -> None:
    """
    执行课程 GraphRAG 索引重建并维护防抖状态。

    :param course_id: 课程 ID。
    :return: None。
    """
    try:
        refresh_rag_corpus(course_id=course_id)
        Resource.objects.filter(course_id=course_id, processing_status__in=["uploaded", "running"]).update(
            processing_status="ready",
            processing_message="GraphRAG 索引已刷新",
        )
    except Exception as error:
        logger.warning("课程 GraphRAG 索引重建失败: course=%s error=%s", course_id, error)
        Resource.objects.filter(course_id=course_id).update(
            processing_status="failed",
            processing_message=f"GraphRAG 索引重建失败: {error}",
        )
    finally:
        with _BUILDING_LOCK:
            _BUILDING_COURSE_IDS.discard(course_id)


def is_course_rag_building(course_id: int) -> bool:
    """
    判断课程索引是否正在后台重建。

    :param course_id: 课程 ID。
    :return: 是否重建中。
    """
    with _BUILDING_LOCK:
        return course_id in _BUILDING_COURSE_IDS


def collect_rag_overview() -> dict[str, object]:
    """
    汇总全局 RAG 索引状态。

    :return: 课程索引概览。
    """
    course_ids = list(Course.objects.values_list("id", flat=True))
    indexed_courses = 0
    stale_courses = 0
    absent_courses = 0
    failed_courses = 0
    building_courses = 0
    for course_id in course_ids:
        state = str(build_course_rag_status(int(course_id)).get("state") or "")
        if state == "indexed":
            indexed_courses += 1
        elif state == "stale":
            stale_courses += 1
        elif state == "absent":
            absent_courses += 1
        elif state == "failed":
            failed_courses += 1
        elif state == "building":
            building_courses += 1
    return {
        "status": "ok" if failed_courses == 0 else "degraded",
        "course_count": len(course_ids),
        "indexed_course_count": indexed_courses,
        "stale_course_count": stale_courses,
        "absent_course_count": absent_courses,
        "failed_course_count": failed_courses,
        "building_course_count": building_courses,
    }


def collect_course_rag_index_files() -> list[Path]:
    """
    返回当前 RAG 索引文件列表。

    :return: 索引文件路径列表。
    """
    if not Course.objects.exists():
        return []
    sample_path = get_index_path(int(Course.objects.values_list("id", flat=True).first()))
    index_dir = sample_path.parent
    if not index_dir.exists():
        return []
    return list(index_dir.glob("course_*.json"))
