#!/user/bin/env python
# -*- coding: UTF-8 -*-
'''
学生端 AI 长任务查询 API。
@Project : adaptive-edu
@File : tasks.py
@Author : Qintsg
@Date : 2026-06-17 00:00
'''

from __future__ import annotations

import logging

from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated

from common.core.logging_utils import build_log_message
from ai_services.models import AITask
from ai_services.realtime.task_runner import (
    AITaskValidationError,
    SUPPORTED_AI_TASK_TYPES,
    execute_ai_task,
)
from ai_services.services.agent import resolve_student_course
from ai_services.services.ai_task_records import (
    append_ai_task_progress,
    create_ai_task_record,
    mark_ai_task_completed,
    mark_ai_task_failed,
    serialize_ai_task,
    student_ai_task_queryset,
)
from ai_services.services.ai_meta import attach_ai_meta
from common.http.responses import error_response, success_response
from common.neo4j.service import Neo4jUnavailableError

logger = logging.getLogger(__name__)


def _parse_limit(raw_limit: object) -> int | None:
    """
    解析任务列表数量上限。

    :param raw_limit: 查询参数原始值。
    :return: 数量上限或 None。
    """
    try:
        limit = int(raw_limit or 20)
    except (TypeError, ValueError):
        return None
    return max(1, min(limit, 50))


def _filter_course_or_response(user: object, raw_course_id: object) -> tuple[int | None, object | None]:
    """
    校验可选课程过滤条件。

    :param user: 当前用户。
    :param raw_course_id: 原始课程 ID。
    :return: 课程 ID 与可选错误响应。
    """
    if not raw_course_id:
        return None, None
    access_result = resolve_student_course(user, raw_course_id)
    if access_result.course is None:
        return None, error_response(
            msg=access_result.error_message,
            code=access_result.status_code,
        )
    return access_result.course.id, None


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def ai_tasks(request):
    """
    查询或执行当前学生的 AI 长任务。

    :param request: DRF 请求。
    :return: 任务记录列表或执行结果。
    """
    if request.method == "POST":
        return _run_ai_task(request)
    return _list_ai_tasks(request)


def _list_ai_tasks(request):
    """
    查询当前学生的 AI 长任务记录。

    :param request: DRF 请求。
    :return: 任务记录列表。
    """
    limit = _parse_limit(request.query_params.get("limit"))
    if limit is None:
        return error_response(msg="limit 参数格式错误", code=400)

    course_id, course_error = _filter_course_or_response(request.user, request.query_params.get("course_id"))
    if course_error is not None:
        return course_error

    queryset = student_ai_task_queryset(request.user)
    if course_id is not None:
        queryset = queryset.filter(course_id=course_id)

    task_type = str(request.query_params.get("task_type") or "").strip()
    if task_type:
        if task_type not in dict(AITask.TASK_TYPES):
            return error_response(msg="task_type 参数不支持", code=400)
        queryset = queryset.filter(task_type=task_type)

    status = str(request.query_params.get("status") or "").strip()
    if status:
        if status not in dict(AITask.STATUS_CHOICES):
            return error_response(msg="status 参数不支持", code=400)
        queryset = queryset.filter(status=status)

    tasks = [serialize_ai_task(task) for task in queryset[:limit]]
    return success_response(data={"tasks": tasks, "count": len(tasks)})


def _run_ai_task(request):
    """
    通过 HTTP 执行并持久化 AI 长任务。

    :param request: DRF 请求。
    :return: 任务执行结果。
    """
    task_type = str(request.data.get("task_type") or "").strip()
    params = request.data.get("params")
    if not task_type:
        return error_response(msg="缺少 task_type 参数", code=400, error_code="VALIDATION_ERROR")
    if task_type not in SUPPORTED_AI_TASK_TYPES:
        return error_response(msg="不支持的 AI 任务类型", code=400, error_code="UNSUPPORTED_AI_TASK_TYPE")
    if params is not None and not isinstance(params, dict):
        return error_response(msg="params 参数必须是对象", code=400, error_code="VALIDATION_ERROR")

    task_params = params if isinstance(params, dict) else {}
    task = create_ai_task_record(
        user=request.user,
        task_type=task_type,
        params=task_params,
        transport="http",
    )
    queued_event = {
        "stage": "queued",
        "status": "running",
        "percent": 5,
        "message": "AI 任务已进入执行队列",
    }
    append_ai_task_progress(task, queued_event)

    try:
        execution_result = execute_ai_task(
            user=request.user,
            task_type=task_type,
            params=task_params,
        )
    except AITaskValidationError as error:
        mark_ai_task_failed(
            task,
            message=error.message,
            error_code=error.error_code,
            status_code=error.status_code,
        )
        return error_response(
            msg=error.message,
            code=error.status_code,
            data={"task": serialize_ai_task(task)},
            error_code=error.error_code,
            errors=error.errors,
        )
    except Neo4jUnavailableError:
        mark_ai_task_failed(
            task,
            message="Neo4j 数据库不可用，相关 AI 图谱任务已停止",
            error_code="NEO4J_UNAVAILABLE",
            status_code=503,
        )
        return error_response(
            msg="Neo4j 数据库不可用，相关 AI 图谱任务已停止",
            code=503,
            data={"task": serialize_ai_task(task)},
            error_code="NEO4J_UNAVAILABLE",
            errors={"reason": "neo4j_unavailable"},
        )
    except Exception as exc:  # noqa: BLE001
        logger.error(
            build_log_message(
                "ai_task.http.fail",
                user_id=getattr(request.user, "id", None),
                task_type=task_type,
                error=exc,
            )
        )
        mark_ai_task_failed(
            task,
            message="AI 任务暂时无法完成，请稍后重试。",
            error_code="AI_TASK_ERROR",
            status_code=500,
        )
        return error_response(
            msg="AI 任务暂时无法完成，请稍后重试。",
            code=500,
            data={"task": serialize_ai_task(task)},
            error_code="AI_TASK_ERROR",
            errors={"reason": "ai_task_error"},
        )

    persisted_events = [queued_event, *execution_result.progress_events]
    normalized_result = attach_ai_meta(dict(execution_result.result or {}))
    task = mark_ai_task_completed(
        task,
        result=normalized_result,
        progress_events=persisted_events,
    )
    return success_response(
        data={
            "task": serialize_ai_task(task),
            "result": normalized_result,
        }
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def get_ai_task(request, task_id):
    """
    查询当前学生的 AI 长任务详情。

    :param request: DRF 请求。
    :param task_id: AI 任务 ID。
    :return: 任务详情。
    """
    task = student_ai_task_queryset(request.user).filter(id=task_id).first()
    if task is None:
        return error_response(msg="AI 任务不存在或无权访问", code=404)
    return success_response(data=serialize_ai_task(task))


__all__ = [
    "ai_tasks",
    "get_ai_task",
]
