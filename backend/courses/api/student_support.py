#!/user/bin/env python
# -*- coding: UTF-8 -*-
'''
学生课程接口查询与序列化支撑。
@Project : adaptive-edu
@File : student_support.py
@Author : Qintsg
@Date : 2026-06-13
'''

from __future__ import annotations

from collections.abc import Iterable, Mapping
from decimal import Decimal
from typing import Any

from django.db.models import Count, Q

from courses.models import Class, Course, Enrollment
from learning.models import LearningPath


def build_course_stats_map(course_ids: Iterable[int], user: object | None = None) -> dict[int, dict[str, int | float]]:
    """
    批量构造课程统计字段，避免课程卡片逐项查询。
    :param course_ids: 课程 ID 集合。
    :param user: 当前用户；学生端传入时追加个人学习进度。
    :return: 以课程 ID 为键的统计字典。
    """

    normalized_course_ids = {int(course_id) for course_id in course_ids if course_id}
    if not normalized_course_ids:
        return {}

    stats_map = {
        course_id: {
            "knowledge_count": 0,
            "resource_count": 0,
            "total_nodes": 0,
            "completed_nodes": 0,
            "progress_rate": 0.0,
            "progress": 0.0,
        }
        for course_id in normalized_course_ids
    }

    course_rows = Course.objects.filter(id__in=normalized_course_ids).annotate(
        knowledge_count=Count(
            "knowledge_points",
            filter=Q(knowledge_points__is_published=True),
            distinct=True,
        ),
        resource_count=Count(
            "resources",
            filter=Q(resources__is_visible=True),
            distinct=True,
        ),
    ).values("id", "knowledge_count", "resource_count")
    for row in course_rows:
        course_id = int(row["id"])
        stats_map[course_id]["knowledge_count"] = int(row["knowledge_count"] or 0)
        stats_map[course_id]["resource_count"] = int(row["resource_count"] or 0)

    if user is not None and getattr(user, "is_authenticated", False):
        path_rows = LearningPath.objects.filter(
            user=user,
            course_id__in=normalized_course_ids,
        ).values("course_id").annotate(
            total_nodes=Count("nodes", distinct=True),
            completed_nodes=Count(
                "nodes",
                filter=Q(nodes__status="completed"),
                distinct=True,
            ),
        )
        for row in path_rows:
            course_id = int(row["course_id"])
            total_nodes = int(row["total_nodes"] or 0)
            completed_nodes = int(row["completed_nodes"] or 0)
            progress_rate = _round_rate(completed_nodes, total_nodes)
            stats_map[course_id].update(
                {
                    "total_nodes": total_nodes,
                    "completed_nodes": completed_nodes,
                    "progress_rate": progress_rate,
                    "progress": progress_rate,
                },
            )

    return stats_map


def build_student_course_item(
    *,
    course_summary: Mapping[str, object | None],
    enrollment: Enrollment,
    stats_map: Mapping[int, Mapping[str, int | float]],
) -> dict[str, object | None]:
    """
    序列化学生课程选择页列表项。
    :param course_summary: 班级发布课程摘要。
    :param enrollment: 学生入班记录。
    :param stats_map: 批量统计字段。
    :return: 前端课程卡片可直接使用的课程项。
    """

    class_obj = enrollment.class_obj
    course_id = _coerce_int(course_summary.get("course_id"))
    teacher = class_obj.teacher
    teacher_username = teacher.username if teacher else None
    teacher_real_name = teacher.real_name if teacher else None
    return {
        "course_id": course_id,
        "course_name": course_summary.get("course_name"),
        "course_cover": course_summary.get("course_cover"),
        "term": course_summary.get("term") or class_obj.semester or "",
        "class_id": class_obj.id,
        "class_name": class_obj.name,
        "teacher_name": teacher_real_name or teacher_username,
        "enrolled_at": enrollment.enrolled_at.isoformat(),
        **_stats_for_course(course_id, stats_map),
    }


def build_teacher_course_item(
    *,
    course: Course,
    class_obj: Class,
    student_count: int,
    stats_map: Mapping[int, Mapping[str, int | float]],
) -> dict[str, object | None]:
    """
    序列化教师可访问课程列表项，兼容原课程切换器字段。
    :param course: 课程对象。
    :param class_obj: 发布课程的班级。
    :param student_count: 班级学生数。
    :param stats_map: 批量统计字段。
    :return: 课程列表项。
    """

    return {
        "course_id": course.id,
        "course_name": course.name,
        "course_cover": course.cover.url if course.cover else None,
        "term": course.term or class_obj.semester or "",
        "class_id": class_obj.id,
        "class_name": class_obj.name,
        "student_count": student_count,
        **_stats_for_course(course.id, stats_map),
    }


def _round_rate(completed_nodes: int, total_nodes: int) -> float:
    """
    计算完成率并保留两位小数。
    :param completed_nodes: 已完成节点数。
    :param total_nodes: 总节点数。
    :return: 0 到 1 之间的完成率。
    """

    if total_nodes <= 0:
        return 0.0
    return float((Decimal(completed_nodes) / Decimal(total_nodes)).quantize(Decimal("0.01")))


def _coerce_int(value: Any) -> int | None:
    """
    将课程 ID 收敛为整数。
    :param value: 任意输入值。
    :return: 整数或空值。
    """

    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _stats_for_course(
    course_id: int | None,
    stats_map: Mapping[int, Mapping[str, int | float]],
) -> dict[str, int | float]:
    """
    读取课程统计字段并补齐默认值。
    :param course_id: 课程 ID。
    :param stats_map: 批量统计字段。
    :return: 单课程统计字段。
    """

    stats = stats_map.get(course_id or 0, {})
    return {
        "knowledge_count": int(stats.get("knowledge_count", 0) or 0),
        "resource_count": int(stats.get("resource_count", 0) or 0),
        "total_nodes": int(stats.get("total_nodes", 0) or 0),
        "completed_nodes": int(stats.get("completed_nodes", 0) or 0),
        "progress_rate": float(stats.get("progress_rate", 0) or 0),
        "progress": float(stats.get("progress", 0) or 0),
    }
