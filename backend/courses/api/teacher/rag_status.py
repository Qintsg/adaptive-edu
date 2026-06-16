#!/user/bin/env python
# -*- coding: UTF-8 -*-
'''
教师端课程 RAG 索引状态接口。
@Project : adaptive-edu
@File : rag_status.py
@Author : Qintsg
@Date : 2026-06-16 00:00
'''

from __future__ import annotations

from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response

from common.http.permissions import IsTeacherOrAdmin
from common.http.responses import error_response, success_response
from courses.models import Course
from tools.rag_status import build_course_rag_status, dispatch_course_rag_rebuild


def require_course_access(request: Request, course_id: int) -> Response | None:
    """
    校验教师或管理员是否可查看课程运维状态。

    :param request: DRF 请求。
    :param course_id: 课程 ID。
    :return: 错误响应或 None。
    """
    try:
        course = Course.objects.get(id=course_id)
    except Course.DoesNotExist:
        return error_response(msg="课程不存在", code=404)
    if not course.can_edit(request.user):
        return error_response(msg="权限不足", code=403)
    return None


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsTeacherOrAdmin])
def teacher_course_rag_status(request: Request, course_id: int) -> Response:
    """
    获取课程 GraphRAG 索引状态。

    :param request: DRF 请求。
    :param course_id: 课程 ID。
    :return: 课程索引状态响应。
    """
    permission_error = require_course_access(request, course_id)
    if permission_error:
        return permission_error
    return success_response(data=build_course_rag_status(course_id))


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsTeacherOrAdmin])
def teacher_course_rag_rebuild(request: Request, course_id: int) -> Response:
    """
    后台触发课程 GraphRAG 索引重建。

    :param request: DRF 请求。
    :param course_id: 课程 ID。
    :return: 调度结果。
    """
    permission_error = require_course_access(request, course_id)
    if permission_error:
        return permission_error
    result = dispatch_course_rag_rebuild(course_id)
    if not result.accepted:
        return error_response(msg=result.message, code=409, data=result.status)
    return success_response(data=result.status, msg=result.message)
