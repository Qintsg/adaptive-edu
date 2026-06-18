"""教师端班级学生管理与学生画像视图。"""
from __future__ import annotations

from datetime import datetime, timedelta

from django.db.models import Avg, Count, Max, Q
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.http.permissions import IsTeacherOrAdmin
from common.http.responses import error_response, forbidden_response, success_response

from courses.models import Class, Course, Enrollment


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsTeacherOrAdmin])
def class_students(request, class_id):
    """获取班级学生列表。"""
    user = request.user
    try:
        class_obj = Class.objects.get(id=class_id)
    except Class.DoesNotExist:
        return error_response(msg="班级不存在", code=404)
    if user.role == "teacher" and class_obj.teacher_id != user.id:
        return forbidden_response(msg="无权查看此班级的学生")

    enrollments = Enrollment.objects.filter(class_obj=class_obj, role="student").select_related("user")
    students = [{"user_id": enrollment.user.id, "username": enrollment.user.username, "real_name": enrollment.user.real_name, "student_id": enrollment.user.student_id, "email": enrollment.user.email, "role": enrollment.role, "enrolled_at": enrollment.enrolled_at.isoformat()} for enrollment in enrollments]
    course_name = class_obj.course.name if class_obj.course else None
    return success_response(data={"class_id": class_id, "class_name": class_obj.name, "course_name": course_name, "total": len(students), "students": students})


@api_view(["DELETE"])
@permission_classes([IsAuthenticated, IsTeacherOrAdmin])
def remove_student_from_class(request, class_id, user_id):
    """从班级中移除学生。"""
    user = request.user
    try:
        class_obj = Class.objects.get(id=class_id)
    except Class.DoesNotExist:
        return error_response(msg="班级不存在", code=404)
    if user.role == "teacher" and class_obj.teacher_id != user.id:
        return forbidden_response(msg="无权管理此班级")
    try:
        enrollment = Enrollment.objects.get(class_obj=class_obj, user_id=user_id)
    except Enrollment.DoesNotExist:
        return error_response(msg="该学生不在此班级中", code=404)
    enrollment.delete()
    return success_response(msg="学生已从班级中移除")


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsTeacherOrAdmin])
def get_class_student_profiles(request, class_id):
    """获取班级学生画像列表。"""
    from assessments.models import AbilityScore
    from exams.models import ExamSubmission
    from exams.services.submission_state import submitted_submissions
    from knowledge.models import KnowledgeMastery
    from learning.models import NodeProgress
    from users.models import HabitPreference

    user = request.user
    try:
        class_obj = Class.objects.get(id=class_id)
    except Class.DoesNotExist:
        return error_response(msg="班级不存在", code=404)
    if user.role == "teacher" and class_obj.teacher_id != user.id:
        return forbidden_response(msg="无权查看此班级的学生画像")

    enrollments = Enrollment.objects.filter(class_obj=class_obj, role="student").select_related("user")
    course, course_error = resolve_class_profile_course(class_obj, request.query_params.get("course_id"))
    if course_error:
        return course_error
    student_ids = [enrollment.user_id for enrollment in enrollments]
    course_options = build_class_course_options(class_obj)
    ability_by_user = {}
    ability_queryset = AbilityScore.objects.filter(user_id__in=student_ids)
    if course is not None:
        ability_queryset = ability_queryset.filter(course=course)
    for ability in ability_queryset:
        if ability.user_id not in ability_by_user:
            ability_by_user[ability.user_id] = ability
    habit_by_user = {}
    for habit in HabitPreference.objects.filter(user_id__in=student_ids):
        if habit.user_id not in habit_by_user:
            habit_by_user[habit.user_id] = habit
    mastery_by_user = {}
    if course:
        for mastery in KnowledgeMastery.objects.filter(user_id__in=student_ids, course=course).select_related("knowledge_point"):
            mastery_by_user.setdefault(mastery.user_id, []).append({"point_name": mastery.knowledge_point.name, "mastery_rate": float(mastery.mastery_rate)})
    mastery_stats = build_mastery_stats(student_ids, course)
    answer_stats = build_answer_stats(student_ids, course)
    last_active_by_user = build_last_active_map(
        student_ids=student_ids,
        course=course,
        answer_stats=answer_stats,
        mastery_stats=mastery_stats,
        ability_queryset=ability_queryset,
        node_progress_model=NodeProgress,
        exam_submission_model=ExamSubmission,
        submitted_submissions_fn=submitted_submissions,
    )
    class_average = calculate_class_average(mastery_stats)

    profiles = []
    for enrollment in enrollments:
        student = enrollment.user
        ability_score = ability_by_user.get(student.id)
        habit = habit_by_user.get(student.id)
        student_mastery_stats = mastery_stats.get(student.id, {})
        student_answer_stats = answer_stats.get(student.id, {})
        average_mastery = float(student_mastery_stats.get("average_mastery", 0) or 0)
        weak_count = int(student_mastery_stats.get("weak_count", 0) or 0)
        answer_total = int(student_answer_stats.get("total", 0) or 0)
        answer_correct = int(student_answer_stats.get("correct", 0) or 0)
        accuracy = round(answer_correct / answer_total * 100, 1) if answer_total else 0
        last_active_at = last_active_by_user.get(student.id)
        risk = build_student_risk(
            average_mastery=average_mastery,
            weak_count=weak_count,
            answer_total=answer_total,
            accuracy=accuracy,
            last_active_at=last_active_at,
        )
        profiles.append({
            "user_id": student.id,
            "username": student.username,
            "real_name": student.real_name,
            "student_id": student.student_id,
            "enrolled_at": enrollment.enrolled_at.isoformat(),
            "ability_score": ability_score.scores if ability_score is not None else None,
            "habit_preference": {"preferred_resource": habit.preferred_resource, "preferred_study_time": habit.preferred_study_time, "study_pace": habit.study_pace} if habit is not None else None,
            "knowledge_mastery": mastery_by_user.get(student.id, [])[:10],
            "average_mastery": round(average_mastery, 4),
            "average_mastery_percent": round(average_mastery * 100, 1),
            "class_average_mastery": round(class_average, 4),
            "class_average_mastery_percent": round(class_average * 100, 1),
            "weak_mastery_count": weak_count,
            "answer_total": answer_total,
            "answer_accuracy": accuracy,
            "last_active_at": last_active_at.isoformat() if last_active_at else None,
            "risk": risk,
        })
    weekly_active_since = timezone.now() - timedelta(days=7)
    weekly_active = sum(
        1
        for active_time in last_active_by_user.values()
        if active_time is not None and active_time >= weekly_active_since
    )
    return success_response(data={
        "class_id": class_id,
        "class_name": class_obj.name,
        "course": {
            "course_id": course.id,
            "course_name": course.name,
        } if course else None,
        "courses": course_options,
        "class_average_mastery": round(class_average, 4),
        "class_average_mastery_percent": round(class_average * 100, 1),
        "weekly_active": weekly_active,
        "profiles": profiles,
    })


def build_class_course_options(class_obj: Class) -> list[dict[str, object]]:
    """
    构造班级已发布课程选项。

    :param class_obj: 班级对象。
    :return: 课程选项列表。
    """
    class_courses = class_obj.class_courses.filter(
        is_active=True,
    ).select_related("course").order_by("id")
    options = [
        {
            "course_id": class_course.course_id,
            "course_name": class_course.course.name,
        }
        for class_course in class_courses
    ]
    if class_obj.course_id and not any(option["course_id"] == class_obj.course_id for option in options):
        options.insert(
            0,
            {
                "course_id": class_obj.course_id,
                "course_name": class_obj.course.name,
            },
        )
    return options


def build_mastery_stats(student_ids: list[int], course: Course | None) -> dict[int, dict[str, object]]:
    """
    统计班级学生课程掌握度。

    :param student_ids: 学生 ID 列表。
    :param course: 当前课程上下文。
    :return: 以学生 ID 为键的掌握度统计。
    """
    if course is None or not student_ids:
        return {}
    from knowledge.models import KnowledgeMastery

    rows = (
        KnowledgeMastery.objects.filter(user_id__in=student_ids, course=course)
        .values("user_id")
        .annotate(
            average_mastery=Avg("mastery_rate"),
            weak_count=Count("id", filter=Q(mastery_rate__lt=0.6)),
            latest=Max("updated_at"),
        )
    )
    return {
        int(row["user_id"]): {
            "average_mastery": float(row["average_mastery"] or 0),
            "weak_count": int(row["weak_count"] or 0),
            "latest": row["latest"],
        }
        for row in rows
    }


def build_answer_stats(student_ids: list[int], course: Course | None) -> dict[int, dict[str, object]]:
    """
    统计班级学生课程答题表现。

    :param student_ids: 学生 ID 列表。
    :param course: 当前课程上下文。
    :return: 以学生 ID 为键的答题统计。
    """
    if course is None or not student_ids:
        return {}
    from assessments.models import AnswerHistory

    rows = (
        AnswerHistory.objects.filter(user_id__in=student_ids, course=course)
        .values("user_id")
        .annotate(
            total=Count("id"),
            correct=Count("id", filter=Q(is_correct=True)),
            latest=Max("answered_at"),
        )
    )
    return {
        int(row["user_id"]): {
            "total": int(row["total"] or 0),
            "correct": int(row["correct"] or 0),
            "latest": row["latest"],
        }
        for row in rows
    }


def build_last_active_map(
    *,
    student_ids: list[int],
    course: Course | None,
    answer_stats: dict[int, dict[str, object]],
    mastery_stats: dict[int, dict[str, object]],
    ability_queryset,
    node_progress_model,
    exam_submission_model,
    submitted_submissions_fn,
) -> dict[int, datetime | None]:
    """
    汇总课程内可证明的最近学习活动时间。

    :param student_ids: 学生 ID 列表。
    :param course: 当前课程上下文。
    :param answer_stats: 答题统计。
    :param mastery_stats: 掌握度统计。
    :param ability_queryset: 能力评分查询集。
    :param node_progress_model: 路径节点进度模型。
    :param exam_submission_model: 作业提交模型。
    :param submitted_submissions_fn: 正式提交过滤函数。
    :return: 以学生 ID 为键的最近活动时间。
    """
    last_active_by_user: dict[int, datetime | None] = {student_id: None for student_id in student_ids}
    for user_id, stats in answer_stats.items():
        merge_last_active(last_active_by_user, user_id, stats.get("latest"))
    for user_id, stats in mastery_stats.items():
        merge_last_active(last_active_by_user, user_id, stats.get("latest"))
    for row in ability_queryset.values("user_id").annotate(latest=Max("updated_at")):
        merge_last_active(last_active_by_user, int(row["user_id"]), row["latest"])
    if course is not None and student_ids:
        node_rows = (
            node_progress_model.objects.filter(user_id__in=student_ids, node__path__course=course)
            .values("user_id")
            .annotate(latest=Max("updated_at"))
        )
        for row in node_rows:
            merge_last_active(last_active_by_user, int(row["user_id"]), row["latest"])
        submission_rows = (
            submitted_submissions_fn(
                exam_submission_model.objects.filter(user_id__in=student_ids, exam__course=course)
            )
            .values("user_id")
            .annotate(latest=Max("submitted_at"))
        )
        for row in submission_rows:
            merge_last_active(last_active_by_user, int(row["user_id"]), row["latest"])
    return last_active_by_user


def merge_last_active(last_active_by_user: dict[int, datetime | None], user_id: int, value: object) -> None:
    """
    合并单个学习活动时间。

    :param last_active_by_user: 当前活动时间映射。
    :param user_id: 学生 ID。
    :param value: 候选时间。
    :return: None。
    """
    if not isinstance(value, datetime):
        return
    current = last_active_by_user.get(user_id)
    if current is None or value > current:
        last_active_by_user[user_id] = value


def calculate_class_average(mastery_stats: dict[int, dict[str, object]]) -> float:
    """
    计算班级平均掌握度。

    :param mastery_stats: 学生掌握度统计。
    :return: 0 到 1 之间的均值。
    """
    values = [
        float(stats.get("average_mastery", 0) or 0)
        for stats in mastery_stats.values()
        if stats.get("average_mastery") is not None
    ]
    return sum(values) / len(values) if values else 0


def build_student_risk(
    *,
    average_mastery: float,
    weak_count: int,
    answer_total: int,
    accuracy: float,
    last_active_at: datetime | None,
) -> dict[str, object]:
    """
    根据课程画像指标生成学生风险标记。

    :param average_mastery: 平均掌握度，0 到 1。
    :param weak_count: 薄弱知识点数量。
    :param answer_total: 课程答题总数。
    :param accuracy: 答题正确率百分比。
    :param last_active_at: 最近学习活动时间。
    :return: 风险标记。
    """
    reasons: list[str] = []
    days_inactive = None
    if last_active_at is not None:
        days_inactive = max((timezone.now() - last_active_at).days, 0)
    if average_mastery and average_mastery < 0.4:
        reasons.append("平均掌握度低于 40%")
    elif average_mastery < 0.6:
        reasons.append("平均掌握度低于 60%")
    if weak_count >= 3:
        reasons.append(f"{weak_count} 个薄弱知识点")
    if answer_total >= 3 and accuracy < 60:
        reasons.append("答题正确率低于 60%")
    if days_inactive is None:
        reasons.append("暂无课程学习活动")
    elif days_inactive >= 14:
        reasons.append("超过 14 天未活跃")
    elif days_inactive >= 7:
        reasons.append("超过 7 天未活跃")

    if not reasons:
        return {"level": "low", "label": "稳定", "reasons": []}
    if average_mastery < 0.4 or weak_count >= 3 or (answer_total >= 3 and accuracy < 60) or days_inactive is None or (days_inactive is not None and days_inactive >= 14):
        level = "high"
        label = "高风险"
    else:
        level = "medium"
        label = "需关注"
    return {"level": level, "label": label, "reasons": reasons}


def resolve_class_profile_course(
    class_obj: Class,
    raw_course_id: object,
) -> tuple[Course | None, Response | None]:
    """
    解析班级学生画像使用的课程上下文。

    :param class_obj: 班级对象。
    :param raw_course_id: 可选课程 ID。
    :return: `(course, error_response)`；未找到课程上下文时 course 为 None。
    """
    if raw_course_id not in (None, ""):
        try:
            course_id = int(str(raw_course_id).strip())
        except (TypeError, ValueError):
            return None, error_response(msg="课程ID格式错误")
        if class_obj.course_id == course_id:
            return class_obj.course, None
        class_course = class_obj.class_courses.filter(
            course_id=course_id,
            is_active=True,
        ).select_related("course").first()
        if class_course is None:
            return None, error_response(msg="课程不属于该班级")
        return class_course.course, None

    if class_obj.course is not None:
        return class_obj.course, None

    class_course = class_obj.class_courses.filter(is_active=True).select_related("course").order_by("id").first()
    return (class_course.course if class_course is not None else None), None
