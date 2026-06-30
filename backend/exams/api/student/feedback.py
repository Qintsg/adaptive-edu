"""学生端考试反馈报告视图。"""
from __future__ import annotations

from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.http.permissions import IsStudent
from common.http.responses import error_response, success_response

from exams.models import ExamSubmission, FeedbackReport
from exams.api.student.helpers import (
    FeedbackOverviewInput,
    build_feedback_overview,
    build_submission_feedback_snapshot,
    normalize_feedback_history_item,
    normalize_feedback_payload,
)
from exams.services.submission_state import is_submission_submitted, submitted_submissions


def _parse_history_limit(raw_limit: object) -> int:
    """
    解析反馈报告历史列表条数。

    :param raw_limit: 查询参数中的 limit 值。
    :return: 限制在 1 到 50 之间的列表条数。
    """
    try:
        return min(max(1, int(raw_limit or 12)), 50)
    except (TypeError, ValueError):
        return 12


def _parse_history_course_id(raw_course_id: object) -> tuple[int | None, Response | None]:
    """
    解析反馈报告历史的课程筛选参数。

    :param raw_course_id: 查询参数中的 course_id 值。
    :return: `(course_id, error)`；参数为空时 course_id 为 None。
    """
    if raw_course_id in (None, ""):
        return None, None
    try:
        course_id = int(str(raw_course_id).strip())
    except (TypeError, ValueError):
        return None, error_response(msg="course_id 必须是正整数", code=400)
    if course_id <= 0:
        return None, error_response(msg="course_id 必须是正整数", code=400)
    return course_id, None


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsStudent])
def list_feedback_reports(request):
    """
    获取当前学生的反馈报告历史列表。

    :param request: DRF 请求对象。
    :return: 当前用户的反馈报告摘要列表。
    """
    reports = (
        FeedbackReport.objects.filter(
            user=request.user,
            exam__isnull=False,
            status="completed",
            exam_submission__status=ExamSubmission.STATUS_SUBMITTED,
        )
        .select_related("exam", "exam_submission")
        .order_by("-generated_at")
    )
    course_id, course_error = _parse_history_course_id(request.query_params.get("course_id"))
    if course_error is not None:
        return course_error
    if course_id is not None:
        reports = reports.filter(exam__course_id=course_id)

    limit = _parse_history_limit(request.query_params.get("limit"))
    total = reports.count()
    return success_response(
        data={
            "total": total,
            "reports": [
                normalize_feedback_history_item(report)
                for report in reports[:limit]
            ],
        }
    )


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsStudent])
def generate_feedback_report(request):
    """生成反馈报告。"""
    exam_id = request.data.get("exam_id")
    force = request.data.get("force", False)
    if not exam_id:
        return error_response(msg="缺少作业ID")

    user = request.user
    try:
        submission = submitted_submissions(
            ExamSubmission.objects.filter(exam_id=exam_id, user=user)
        ).get()
    except ExamSubmission.DoesNotExist:
        return error_response(msg="您尚未完成该作业", code=404)

    report = FeedbackReport.objects.filter(exam_id=exam_id, user=user).first()
    snapshot = build_submission_feedback_snapshot(submission)
    question_details = snapshot["question_details"]
    has_submitted_report = bool(report and is_submission_submitted(report.exam_submission))
    if report and not has_submitted_report:
        report.exam_submission = submission
        report.save(update_fields=["exam_submission"])
    if report and has_submitted_report and report.status == "completed" and not force:
        return success_response(data=normalize_feedback_payload(report, question_details))

    overview = dict(report.overview) if report and isinstance(report.overview, dict) else {}
    overview.update(build_feedback_overview(
        FeedbackOverviewInput(
            score=snapshot["grading"]["score"],
            total_score=submission.exam.total_score,
            passed=snapshot["passed"],
            correct_count=snapshot["correct_count"],
            total_count=snapshot["total_count"],
            accuracy=snapshot["accuracy"],
            kt_analysis=overview.get("kt_analysis", {}),
            summary=str(overview.get("summary", "")),
            knowledge_gaps=overview.get("knowledge_gaps", []),
        )
    ))
    report, _ = FeedbackReport.objects.update_or_create(
        exam_id=exam_id,
        user=user,
        defaults={
            "exam_submission": submission,
            "status": "pending",
            "overview": overview,
            "analysis": "",
            "recommendations": [],
            "next_tasks": [],
            "conclusion": "",
        },
    )

    from exams.reports.service import enqueue_feedback_report_on_commit
    enqueue_feedback_report_on_commit(report.id, force=bool(force))

    msg = "AI 反馈报告已重新排队生成" if force else "AI 反馈报告生成中"
    return success_response(data=normalize_feedback_payload(report, question_details), msg=msg)


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsStudent])
def get_feedback_report(request, exam_id):
    """
    获取反馈报告。

    :param request: DRF 请求对象。
    :param exam_id: 作业 ID。
    :return: 只返回正式提交产生的反馈报告。
    """
    report = (
        FeedbackReport.objects
        .filter(exam_id=exam_id, user=request.user)
        .select_related("exam", "exam_submission")
        .first()
    )
    if not report or not report.exam or not is_submission_submitted(report.exam_submission):
        return error_response(msg="报告不存在", code=404)

    snapshot = build_submission_feedback_snapshot(report.exam_submission)
    question_details = snapshot["question_details"]
    return success_response(data=normalize_feedback_payload(report, question_details))
