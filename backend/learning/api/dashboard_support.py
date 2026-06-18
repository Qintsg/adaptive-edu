#!/user/bin/env python
# -*- coding: UTF-8 -*-
'''
学生学习中心聚合数据构造辅助函数。
@Project : adaptive-edu
@File : dashboard_support.py
@Author : Qintsg
@Date : 2026-06-13
'''

from __future__ import annotations

import logging
from datetime import timedelta
from typing import Any

from django.utils import timezone

from assessments.models import AssessmentStatus
from exams.api.student.exam_support import (
    ExamListParams,
    build_visible_exam_queryset,
)
from exams.models import Exam, ExamSubmission, FeedbackReport
from exams.services.submission_state import submitted_submissions
from knowledge.models import KnowledgeMastery
from learning.models import NodeProgress, PathNode

logger = logging.getLogger(__name__)


def serialize_node_preview(node: PathNode) -> dict[str, object]:
    """
    序列化路径节点预览。
    :param node: 路径节点。
    :return: 节点预览字典。
    """

    return {
        "node_id": node.id,
        "title": node.title,
        "knowledge_point_name": node.knowledge_point.name
        if node.knowledge_point
        else "",
        "status": node.status,
        "node_type": node.node_type,
        "estimated_minutes": node.estimated_minutes,
        "order": node.order_index,
        "order_index": node.order_index,
    }


def build_continue_node(nodes: list[PathNode]) -> dict[str, object] | None:
    """
    从路径节点中选择最适合作为继续学习入口的节点。
    :param nodes: 当前路径节点列表。
    :return: 继续学习节点；无路径时返回 None。
    """

    if not nodes:
        return None

    ordered_nodes = sorted(nodes, key=lambda node: (node.order_index, node.id))
    active_node = next((node for node in ordered_nodes if node.status == "active"), None)
    candidate = active_node or next(
        (
            node
            for node in ordered_nodes
            if node.status not in {"completed", "skipped", "locked"}
        ),
        None,
    )
    if candidate is None:
        candidate = next(
            (node for node in ordered_nodes if node.status not in {"completed", "skipped"}),
            None,
        )
    if candidate is None:
        return {
            "node_id": None,
            "title": "本轮路径已完成",
            "knowledge_point_name": "",
            "node_type": "summary",
            "status": "completed",
            "estimated_minutes": 0,
            "order": None,
            "task_url": "/student/learning-path",
            "reason": "当前路径节点均已完成，可复盘或刷新路径。",
        }

    reason = "正在学习的节点" if candidate.status == "active" else "下一个可推进节点"
    if candidate.status == "locked":
        reason = "后续节点暂未解锁，可先查看路径规划"
    return {
        "node_id": candidate.id,
        "title": candidate.title,
        "knowledge_point_id": candidate.knowledge_point_id,
        "knowledge_point_name": candidate.knowledge_point.name
        if candidate.knowledge_point
        else "",
        "node_type": candidate.node_type,
        "status": candidate.status,
        "estimated_minutes": candidate.estimated_minutes,
        "order": candidate.order_index,
        "task_url": f"/student/task/{candidate.id}",
        "reason": reason,
    }


def serialize_weak_point(mastery: KnowledgeMastery) -> dict[str, object]:
    """
    序列化薄弱知识点。
    :param mastery: 掌握度记录。
    :return: 薄弱点字典。
    """

    point = mastery.knowledge_point
    return {
        "point_id": mastery.knowledge_point_id,
        "name": point.name if point else "未知知识点",
        "mastery_rate": float(mastery.mastery_rate),
        "chapter": point.chapter if point else "",
        "action_url": f"/student/knowledge-map?point_id={mastery.knowledge_point_id}",
    }


def load_pending_exams(user: Any, course_id: int) -> list[Exam]:
    """
    读取学生当前课程的未提交考试/作业。
    :param user: 当前用户。
    :param course_id: 课程 ID。
    :return: 待完成考试列表。
    """

    params = ExamListParams(course_id=str(course_id), exam_type=None, page=1, size=20)
    visible_exams = build_visible_exam_queryset(user, params)
    page_exams = list(visible_exams[:20])
    exam_ids = [int(exam.id) for exam in page_exams]
    submitted_exam_ids = set(
        submitted_submissions(ExamSubmission.objects.filter(user=user, exam_id__in=exam_ids))
        .values_list("exam_id", flat=True)
    )
    return [exam for exam in page_exams if int(exam.id) not in submitted_exam_ids]


def serialize_pending_exam(exam: Exam) -> dict[str, object]:
    """
    序列化待完成考试。
    :param exam: 考试对象。
    :return: 待完成考试字典。
    """

    return {
        "id": exam.id,
        "exam_id": exam.id,
        "title": exam.title,
        "type": exam.exam_type,
        "duration": exam.duration,
        "deadline": exam.end_time.isoformat() if exam.end_time else None,
        "start_time": exam.start_time.isoformat() if exam.start_time else None,
        "action_url": f"/student/exam/{exam.id}",
    }


def build_dashboard_todos(
    user: Any,
    course_id: int,
    pending_exams: object,
) -> list[dict[str, object]]:
    """
    构建仪表盘今日待办。
    :param user: 当前用户。
    :param course_id: 课程 ID。
    :param pending_exams: 已序列化的待考试列表。
    :return: 待办列表。
    """

    todos: list[dict[str, object]] = []
    status = AssessmentStatus.objects.filter(user=user, course_id=course_id).first()
    ability_done = user.ability_scores.exists()
    habit_done = hasattr(user, "habit_preference")
    knowledge_done = status.knowledge_done if status else False
    if not ability_done:
        todos.append(
            build_assessment_todo(
                "ability",
                "学习能力评测",
                "完成后可用于路径规划和学习建议。",
                "/student/assessment/ability",
                10,
            )
        )
    if not habit_done:
        todos.append(
            build_assessment_todo(
                "habit",
                "学习偏好问卷",
                "补齐偏好信息后，推荐内容会更贴近你的学习习惯。",
                "/student/assessment/habit",
                20,
            )
        )
    if not knowledge_done:
        todos.append(
            build_assessment_todo(
                "knowledge",
                "课程知识测评",
                "用于定位当前课程的薄弱知识点。",
                "/student/assessment/knowledge",
                30,
            )
        )

    for item in pending_exams if isinstance(pending_exams, list) else []:
        exam = item if isinstance(item, dict) else {}
        todos.append(
            {
                "kind": "exam",
                "id": exam.get("exam_id") or exam.get("id"),
                "title": exam.get("title") or "未命名作业",
                "description": "未提交的课程作业或测验。",
                "deadline": exam.get("deadline"),
                "action_url": exam.get("action_url"),
                "priority": 40,
            }
        )
    return sorted(
        todos,
        key=lambda todo: (
            todo.get("deadline") is None,
            str(todo.get("deadline") or ""),
            int(todo.get("priority") or 99),
        ),
    )[:6]


def build_assessment_todo(
    kind: str,
    title: str,
    description: str,
    action_url: str,
    priority: int,
) -> dict[str, object]:
    """
    构建测评待办项。
    :param kind: 待办类型。
    :param title: 标题。
    :param description: 描述。
    :param action_url: 操作地址。
    :param priority: 排序优先级。
    :return: 待办字典。
    """

    return {
        "kind": kind,
        "id": kind,
        "title": title,
        "description": description,
        "deadline": None,
        "action_url": action_url,
        "priority": priority,
    }


def build_recent_activity(user: Any, course_id: int) -> list[dict[str, object]]:
    """
    构建最近 7 天活动统计。
    :param user: 当前用户。
    :param course_id: 课程 ID。
    :return: 近 7 天活动列表。
    """

    today = timezone.localdate()
    start_date = today - timedelta(days=6)
    activity_map = {
        start_date + timedelta(days=offset): {
            "date": (start_date + timedelta(days=offset)).isoformat(),
            "node_updates": 0,
            "exam_submissions": 0,
            "total": 0,
        }
        for offset in range(7)
    }

    node_progress_rows = (
        NodeProgress.objects.filter(
            user=user,
            node__path__course_id=course_id,
            updated_at__date__gte=start_date,
        )
        .values_list("updated_at", flat=True)
    )
    for updated_at in node_progress_rows:
        activity_date = timezone.localtime(updated_at).date()
        if activity_date in activity_map:
            activity_map[activity_date]["node_updates"] += 1
            activity_map[activity_date]["total"] += 1

    submission_rows = (
        submitted_submissions(ExamSubmission.objects.filter(
            user=user,
            exam__course_id=course_id,
            submitted_at__date__gte=start_date,
        ))
        .values_list("submitted_at", flat=True)
    )
    for submitted_at in submission_rows:
        activity_date = timezone.localtime(submitted_at).date()
        if activity_date in activity_map:
            activity_map[activity_date]["exam_submissions"] += 1
            activity_map[activity_date]["total"] += 1
    return list(activity_map.values())


def build_latest_feedback(user: Any, course_id: int) -> dict[str, object] | None:
    """
    读取最新反馈报告摘要。
    :param user: 当前用户。
    :param course_id: 课程 ID。
    :return: 最新反馈摘要；无数据时返回 None。
    """

    report = (
        FeedbackReport.objects.filter(user=user)
        .filter(exam__course_id=course_id)
        .select_related("exam")
        .order_by("-generated_at")
        .first()
    )
    if not report:
        report = (
            FeedbackReport.objects.filter(
                user=user,
                assessment_result__course_id=course_id,
            )
            .select_related("assessment_result")
            .order_by("-generated_at")
            .first()
        )
    if not report:
        return None

    summary = report.conclusion or ""
    if not summary and isinstance(report.overview, dict):
        summary = str(report.overview.get("summary") or report.overview.get("comment") or "")
    return {
        "report_id": report.id,
        "exam_id": report.exam_id,
        "status": report.status,
        "summary": summary,
        "generated_at": report.generated_at.isoformat() if report.generated_at else None,
        "action_url": f"/student/feedback/{report.exam_id}" if report.exam_id else "/student/profile",
    }


def build_latest_agent_run(user: Any, course_id: int) -> dict[str, object] | None:
    """
    读取最近一次 Agent 学习包运行。
    :param user: 当前用户。
    :param course_id: 课程 ID。
    :return: Agent 运行摘要；无数据时返回 None。
    """

    try:
        from ai_services.models import AgentRun
    except Exception as exc:
        logger.debug("AgentRun模型不可用: %s", exc)
        return None

    run = (
        AgentRun.objects.filter(user=user, course_id=course_id)
        .order_by("-updated_at")
        .first()
    )
    if not run:
        return None
    return {
        "run_id": run.id,
        "run_type": run.run_type,
        "status": run.status,
        "title": resolve_agent_run_title(run),
        "updated_at": run.updated_at.isoformat() if run.updated_at else None,
        "action_url": "/student/agent-learning",
    }


def resolve_agent_run_title(run: Any) -> str:
    """
    生成 Agent 运行展示标题。
    :param run: AgentRun 对象。
    :return: 标题文本。
    """

    if run.run_type == "learning_package":
        return "个性化学习包"
    if run.run_type == "resource_generation":
        return "AI 资源生成"
    if run.run_type == "profile_dialog":
        return "画像对话"
    return "AI 学习任务"
