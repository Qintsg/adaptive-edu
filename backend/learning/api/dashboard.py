#!/user/bin/env python
# -*- coding: UTF-8 -*-
'''
学生学习中心聚合接口。
@Project : adaptive-edu
@File : dashboard.py
@Author : Qintsg
@Date : 2026-06-13
'''

from __future__ import annotations

import logging

from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response

from common.http.permissions import IsStudent
from common.http.responses import error_response, success_response
from knowledge.models import KnowledgeMastery
from learning.models import LearningPath, PathNode
from learning.api.helpers import _get_authenticated_user, _path_node_sort_key
from learning.api.dashboard_support import (
    build_continue_node,
    build_dashboard_todos,
    build_latest_agent_run,
    build_latest_feedback,
    build_recent_activity,
    load_pending_exams,
    serialize_node_preview,
    serialize_pending_exam,
    serialize_weak_point,
)

logger = logging.getLogger(__name__)

@api_view(["GET"])
@permission_classes([IsAuthenticated, IsStudent])
def student_dashboard(request: Request) -> Response:
    """
    学生仪表盘聚合数据
    GET /api/student/dashboard?course_id=xxx

    合并学习进度、路径预览、画像摘要，减少前端并发请求。
    """
    user = _get_authenticated_user(request)
    course_id = request.query_params.get("course_id")
    if not course_id:
        return error_response(msg="请提供 course_id 参数")

    try:
        course_id = int(course_id)
    except (TypeError, ValueError):
        return error_response(msg="course_id 必须为整数")

    data: dict[str, object] = {
        "progress": 0,
        "study_time": 0,
        "completed_nodes": 0,
        "total_nodes": 0,
        "mastered_points": 0,
        "nodes_preview": [],
        "recent_mastery": [],
        "pending_exams": [],
        "continue_node": None,
        "todo": [],
        "weak_points": [],
        "recent_activity": [],
        "latest_feedback": None,
        "agent_run": None,
    }

    # 学习路径进度
    path = LearningPath.objects.filter(user=user, course_id=course_id).first()
    if path:
        nodes = list(PathNode.objects.filter(path=path).select_related("knowledge_point"))
        total = len(nodes)
        completed = len([node for node in nodes if node.status == "completed"])
        data["total_nodes"] = total
        data["completed_nodes"] = completed
        data["progress"] = completed / total if total > 0 else 0

        # 学习时长以已完成节点的真实估计时间求和，避免固定 30 分钟估算。
        data["study_time"] = sum(
            int(node.estimated_minutes or 0)
            for node in nodes
            if node.status == "completed"
        )

        # 节点预览（前5个，未完成优先）
        data["nodes_preview"] = [
            serialize_node_preview(node)
            for node in sorted(nodes, key=_path_node_sort_key)[:5]
        ]
        data["continue_node"] = build_continue_node(nodes)

    # 知识掌握度
    mastery_qs = KnowledgeMastery.objects.filter(
        user=user, course_id=course_id
    ).select_related("knowledge_point")
    mastered = mastery_qs.filter(mastery_rate__gte=0.8).count()
    data["mastered_points"] = mastered

    # 最近更新的5个知识点掌握度
    data["recent_mastery"] = [
        {
            "name": m.knowledge_point.name if m.knowledge_point else "未知",
            "mastery_rate": float(m.mastery_rate),
            "updated_at": m.updated_at.isoformat()
            if hasattr(m, "updated_at") and m.updated_at
            else "",
        }
        for m in mastery_qs.order_by("-updated_at")[:5]
    ]
    data["weak_points"] = [
        serialize_weak_point(mastery)
        for mastery in mastery_qs.order_by("mastery_rate", "-updated_at")[:3]
    ]

    # 待完成考试
    try:
        pending_exams = load_pending_exams(user, course_id)
        data["pending_exams"] = [
            serialize_pending_exam(exam) for exam in pending_exams[:3]
        ]
    except Exception as e:
        logger.warning("Dashboard待考试数据查询失败: %s", e)

    data["todo"] = build_dashboard_todos(user, course_id, data["pending_exams"])
    data["recent_activity"] = build_recent_activity(user, course_id)
    data["latest_feedback"] = build_latest_feedback(user, course_id)
    data["agent_run"] = build_latest_agent_run(user, course_id)

    return success_response(data=data)
