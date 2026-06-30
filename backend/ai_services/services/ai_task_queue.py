#!/user/bin/env python
# -*- coding: UTF-8 -*-
'''
AI 长任务后台执行队列。
@Project : adaptive-edu
@File : ai_task_queue.py
@Author : Qintsg
@Date : 2026-06-30 00:00
'''

from __future__ import annotations

import logging
from concurrent.futures import ThreadPoolExecutor
from typing import Any

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.conf import settings
from django.db import close_old_connections

from ai_services.models import AITask
from ai_services.realtime.task_runner import AITaskValidationError, execute_ai_task
from ai_services.services.ai_task_records import mark_ai_task_completed, mark_ai_task_failed
from common.core.logging_utils import build_log_message
from common.neo4j.service import Neo4jUnavailableError


logger = logging.getLogger(__name__)
_EXECUTOR = ThreadPoolExecutor(
    max_workers=getattr(settings, "AI_TASK_MAX_WORKERS", 2),
    thread_name_prefix="ai-task",
)


def ai_task_group_name(task_id: int) -> str:
    """
    构造 AI 任务 WebSocket 分组名。

    :param task_id: AI 任务 ID。
    :return: channel layer 分组名。
    """
    return f"ai_task_{task_id}"


def emit_task_event(group_name: str | None, payload: dict[str, Any]) -> None:
    """
    向任务订阅者广播事件；无订阅者时静默跳过。

    :param group_name: channel layer 分组名。
    :param payload: 事件载荷。
    :return: None。
    """
    if not group_name:
        return
    channel_layer = get_channel_layer()
    if channel_layer is None:
        return
    async_to_sync(channel_layer.group_send)(
        group_name,
        {
            "type": "ai.task.event",
            "payload": payload,
        },
    )


def enqueue_ai_task(task: AITask, *, notify_group: str | None = None) -> AITask:
    """
    将 AI 任务交给后台执行器。

    :param task: 已持久化的 AI 任务记录。
    :param notify_group: 可选 WebSocket 事件分组。
    :return: inline 模式返回执行后的任务，否则返回入队任务。
    """
    if getattr(settings, "AI_TASK_EXECUTION_MODE", "background") == "inline":
        return run_ai_task_record(task.id, notify_group=notify_group)
    _EXECUTOR.submit(run_ai_task_record, task.id, notify_group=notify_group)
    return task


def run_ai_task_record(task_id: int, *, notify_group: str | None = None) -> AITask:
    """
    执行单条 AI 任务记录并落库。

    :param task_id: 任务 ID。
    :param notify_group: 可选 WebSocket 事件分组。
    :return: 更新后的任务记录。
    """
    close_old_connections()
    task = AITask.objects.select_related("user").get(id=task_id)
    try:
        execution_result = execute_ai_task(
            user=task.user,
            task_type=task.task_type,
            params=dict(task.params or {}),
        )
    except AITaskValidationError as error:
        task = mark_ai_task_failed(
            task,
            message=error.message,
            error_code=error.error_code,
            status_code=error.status_code,
        )
        emit_task_error(
            task,
            notify_group,
            message=error.message,
            error_code=error.error_code,
            status_code=error.status_code,
        )
        return task
    except Neo4jUnavailableError as error:
        logger.error(build_log_message("ai_task.background.neo4j_unavailable", task_id=task_id, error=error))
        task = mark_ai_task_failed(
            task,
            message="Neo4j 数据库不可用，相关 AI 图谱任务已停止",
            error_code="NEO4J_UNAVAILABLE",
            status_code=503,
        )
        emit_task_error(
            task,
            notify_group,
            message="Neo4j 数据库不可用，相关 AI 图谱任务已停止",
            error_code="NEO4J_UNAVAILABLE",
            status_code=503,
        )
        return task
    except Exception as error:  # noqa: BLE001
        logger.error(build_log_message("ai_task.background.fail", task_id=task_id, error=error))
        task = mark_ai_task_failed(
            task,
            message="AI 任务暂时无法完成，请稍后重试。",
            error_code="AI_TASK_ERROR",
            status_code=500,
        )
        emit_task_error(
            task,
            notify_group,
            message="AI 任务暂时无法完成，请稍后重试。",
            error_code="AI_TASK_ERROR",
            status_code=500,
        )
        return task
    finally:
        close_old_connections()

    progress_events = [*list(task.progress_events or []), *execution_result.progress_events]
    task = mark_ai_task_completed(
        task,
        result=execution_result.result,
        progress_events=progress_events,
    )
    result_payload = dict(task.result_payload or {})
    for event in execution_result.progress_events:
        emit_task_event(
            notify_group,
            {
                "type": "progress",
                "task_type": task.task_type,
                "task_id": task.id,
                **event,
            },
        )
    emit_task_event(
        notify_group,
        {
            "type": "result",
            "task_type": task.task_type,
            "task_id": task.id,
            "result": result_payload,
        },
    )
    emit_task_event(
        notify_group,
        {
            "type": "done",
            "task_type": task.task_type,
            "task_id": task.id,
            "result": result_payload,
            "progress_events": execution_result.progress_events,
            "message": execution_result.message,
            "task": {
                "task_id": task.id,
                "status": task.status,
            },
        },
    )
    return task


def emit_task_error(
    task: AITask,
    group_name: str | None,
    *,
    message: str,
    error_code: str,
    status_code: int,
) -> None:
    """
    推送任务失败事件。

    :param task: AI 任务记录。
    :param group_name: channel layer 分组名。
    :param message: 用户可读错误。
    :param error_code: 稳定错误类型。
    :param status_code: HTTP/WS 对齐状态码。
    :return: None。
    """
    emit_task_event(
        group_name,
        {
            "type": "error",
            "message": message,
            "code": status_code,
            "error_code": error_code,
            "error": {"type": error_code},
            "task_id": task.id,
            "task_type": task.task_type,
        },
    )


__all__ = [
    "ai_task_group_name",
    "emit_task_event",
    "enqueue_ai_task",
    "run_ai_task_record",
]
