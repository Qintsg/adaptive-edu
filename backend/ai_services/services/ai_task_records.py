#!/user/bin/env python
# -*- coding: UTF-8 -*-
'''
AI 长任务持久化记录服务。
@Project : adaptive-edu
@File : ai_task_records.py
@Author : Qintsg
@Date : 2026-06-17 00:00
'''

from __future__ import annotations

from typing import Any

from django.db.models import QuerySet
from django.utils import timezone

from ai_services.models import AITask
from ai_services.services.agent import resolve_student_course
from ai_services.services.ai_meta import attach_ai_meta
from courses.models import Course


def normalize_task_params(params: dict[str, Any]) -> dict[str, Any]:
    """
    规整任务参数为可持久化 JSON。

    :param params: 原始任务参数。
    :return: 安全副本。
    """
    return dict(params or {})


def resolve_course_from_task_params(user: object, params: dict[str, Any]) -> Course | None:
    """
    从任务参数中解析可访问课程。

    :param user: 当前用户。
    :param params: 任务参数。
    :return: 可访问课程或 None。
    """
    course_id = params.get("course_id")
    if not course_id:
        return None
    access_result = resolve_student_course(user, course_id)
    return access_result.course


def create_ai_task_record(
    *,
    user: object,
    task_type: str,
    params: dict[str, Any],
    transport: str = "websocket",
) -> AITask:
    """
    创建 AI 长任务记录。

    :param user: 当前用户。
    :param task_type: 任务类型。
    :param params: 任务参数。
    :param transport: 执行通道。
    :return: 新建任务记录。
    """
    normalized_params = normalize_task_params(params)
    return AITask.objects.create(
        user=user,
        course=resolve_course_from_task_params(user, normalized_params),
        task_type=task_type,
        status="running",
        transport=transport,
        params=normalized_params,
        started_at=timezone.now(),
    )


def append_ai_task_progress(task: AITask, event: dict[str, Any]) -> AITask:
    """
    追加任务进度事件。

    :param task: 任务记录。
    :param event: 进度事件。
    :return: 更新后的任务。
    """
    progress_events = list(task.progress_events or [])
    progress_events.append(dict(event))
    task.progress_events = progress_events
    task.save(update_fields=["progress_events", "updated_at"])
    return task


def mark_ai_task_completed(
    task: AITask,
    *,
    result: dict[str, Any],
    progress_events: list[dict[str, Any]],
) -> AITask:
    """
    标记任务完成并保存结果。

    :param task: 任务记录。
    :param result: 业务结果。
    :param progress_events: 完整进度事件。
    :return: 更新后的任务。
    """
    task.status = "completed"
    task.result_payload = attach_ai_meta(dict(result or {}))
    task.progress_events = [dict(event) for event in progress_events]
    task.error_message = ""
    task.error_code = ""
    task.status_code = 200
    task.finished_at = timezone.now()
    task.save(
        update_fields=[
            "status",
            "result_payload",
            "progress_events",
            "error_message",
            "error_code",
            "status_code",
            "finished_at",
            "updated_at",
        ]
    )
    return task


def mark_ai_task_failed(
    task: AITask,
    *,
    message: str,
    error_code: str,
    status_code: int,
) -> AITask:
    """
    标记任务失败。

    :param task: 任务记录。
    :param message: 用户可读失败原因。
    :param error_code: 稳定错误类型。
    :param status_code: HTTP/WS 对齐状态码。
    :return: 更新后的任务。
    """
    task.status = "failed"
    task.error_message = message
    task.error_code = error_code
    task.status_code = status_code
    task.finished_at = timezone.now()
    task.save(
        update_fields=[
            "status",
            "error_message",
            "error_code",
            "status_code",
            "finished_at",
            "updated_at",
        ]
    )
    return task


def serialize_ai_task(task: AITask) -> dict[str, Any]:
    """
    序列化 AI 任务记录。

    :param task: 任务记录。
    :return: API 响应字典。
    """
    result_payload = dict(task.result_payload or {})
    return {
        "task_id": task.id,
        "task_type": task.task_type,
        "status": task.status,
        "transport": task.transport,
        "course_id": task.course_id,
        "params": dict(task.params or {}),
        "progress_events": list(task.progress_events or []),
        "result": result_payload,
        "error_message": task.error_message,
        "error_code": task.error_code,
        "status_code": task.status_code,
        "started_at": task.started_at.isoformat() if task.started_at else None,
        "finished_at": task.finished_at.isoformat() if task.finished_at else None,
        "created_at": task.created_at.isoformat() if task.created_at else None,
        "updated_at": task.updated_at.isoformat() if task.updated_at else None,
    }


def student_ai_task_queryset(user: object) -> QuerySet[AITask]:
    """
    获取当前学生可见任务记录。

    :param user: 当前用户。
    :return: 任务查询集。
    """
    return AITask.objects.filter(user=user).select_related("course").order_by("-updated_at", "-created_at")


__all__ = [
    "append_ai_task_progress",
    "create_ai_task_record",
    "mark_ai_task_completed",
    "mark_ai_task_failed",
    "resolve_course_from_task_params",
    "serialize_ai_task",
    "student_ai_task_queryset",
]
