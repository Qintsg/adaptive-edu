"""学生端考试提交、结果与统计视图。"""
from __future__ import annotations

from django.db import models, transaction
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated

from common.http.permissions import IsStudent
from common.http.responses import error_response, success_response

from exams.models import Exam, ExamSubmission
from exams.api.student.submission_support import (
    capture_mastery_snapshot_from_records,
    DuplicateExamSubmissionError,
    build_answer_history_batch,
    build_exam_submission_context,
    build_submission_feedback_state,
    persist_answer_histories,
    refresh_exam_kt_analysis,
    sync_result_submission_snapshot,
    upsert_exam_submission_record,
)
from exams.api.student.exam_support import (
    count_saved_answers,
    get_published_exam,
    resolve_exam_detail_access_error,
)
from exams.api.student.helpers import (
    build_feedback_report_ref,
    build_submission_feedback_snapshot,
    resolve_pass_threshold,
)
from exams.services.submission_state import (
    draft_saved_at,
    is_submission_draft,
    is_submission_submitted,
    submitted_submissions,
)


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsStudent])
def exam_submit(request, exam_id):
    """提交考试答案。"""
    answers = request.data.get("answers", {})
    if not isinstance(answers, dict):
        return error_response(msg="答案格式错误，应为字典格式")

    exam = get_published_exam(exam_id)
    if exam is None:
        return error_response(msg="作业不存在", code=404)
    access_error = resolve_exam_detail_access_error(exam, request.user)
    if access_error:
        return error_response(msg=access_error, code=403)

    user = request.user
    if submitted_submissions(ExamSubmission.objects.filter(exam=exam, user=user)).exists():
        return error_response(msg="已经提交过该作业")

    submission_context = build_exam_submission_context(exam, answers)
    with transaction.atomic():
        try:
            submission = upsert_exam_submission_record(
                exam=exam,
                user=user,
                answers=answers,
                context=submission_context,
            )
        except DuplicateExamSubmissionError:
            return error_response(msg="已经提交过该作业")
        history_models, answer_history_records = build_answer_history_batch(
            exam=exam,
            user=user,
            answers=answers,
            context=submission_context,
        )
        persist_answer_histories(history_models)
        mastery_before_snapshot = capture_mastery_snapshot_from_records(
            user=user,
            course_id=exam.course_id,
            answer_history_records=answer_history_records,
        )
        kt_analysis = refresh_exam_kt_analysis(
            user=user,
            exam=exam,
            answer_history_records=answer_history_records,
        )
        report, mastery_changes = build_submission_feedback_state(
            user=user,
            exam=exam,
            submission=submission,
            context=submission_context,
            kt_analysis=kt_analysis,
            mastery_before_snapshot=mastery_before_snapshot,
        )
        from exams.reports.service import enqueue_feedback_report_on_commit
        enqueue_feedback_report_on_commit(report.id, force=True)

    return success_response(
        data={
            "submission_id": submission.id,
            "score": submission_context.score,
            "total_score": float(exam.total_score),
            "pass_score": submission_context.pass_threshold,
            "passed": submission_context.passed,
            "correct_count": submission_context.correct_count,
            "total_count": len(submission_context.questions),
            "accuracy": submission_context.accuracy,
            "question_details": submission_context.question_details,
            "mistakes": [
                {
                    "question_id": mistake["question_id"],
                    "correct_answer": mistake["correct_answer"],
                    "your_answer": mistake["student_answer"],
                    "analysis": mistake["analysis"],
                }
                for mistake in submission_context.grading["mistakes"]
            ],
            "mastery_changes": mastery_changes,
            "feedback_report": build_feedback_report_ref(report),
        },
        msg="作业提交成功",
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsStudent])
def exam_result(request, exam_id):
    """获取考试结果。"""
    try:
        exam = Exam.objects.get(id=exam_id)
    except Exam.DoesNotExist:
        return error_response(msg="作业不存在", code=404)
    try:
        submission = submitted_submissions(
            ExamSubmission.objects.filter(exam=exam, user=request.user)
        ).get()
    except ExamSubmission.DoesNotExist:
        return error_response(msg="您尚未完成该作业", code=404)

    snapshot = build_submission_feedback_snapshot(submission)
    display_score, passed = sync_result_submission_snapshot(submission, snapshot)

    return success_response(data={
        "exam_id": exam.id,
        "exam_title": exam.title,
        "score": display_score,
        "total_score": float(exam.total_score),
        "pass_score": resolve_pass_threshold(exam),
        "passed": passed,
        "submitted_at": submission.submitted_at.isoformat(),
        "correct_count": snapshot["correct_count"],
        "total_count": snapshot["total_count"],
        "accuracy": snapshot["accuracy"],
        "questions": snapshot["question_details"],
        "question_details": snapshot["question_details"],
    })


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated, IsStudent])
def exam_save_draft(request, exam_id):
    """读取或保存考试草稿。"""
    exam = get_published_exam(exam_id)
    if exam is None:
        return error_response(msg="作业不存在", code=404)
    access_error = resolve_exam_detail_access_error(exam, request.user)
    if access_error:
        return error_response(msg=access_error, code=403)

    if request.method == "GET":
        submission = ExamSubmission.objects.filter(exam=exam, user=request.user).first()
        return success_response(data=build_exam_draft_payload(submission))

    answers = request.data.get("answers", {})
    if not isinstance(answers, dict):
        return error_response(msg="草稿答案格式错误，应为字典格式")

    saved_at = timezone.now()
    with transaction.atomic():
        submission, created = (
            ExamSubmission.objects.select_for_update()
            .get_or_create(
                exam=exam,
                user=request.user,
                defaults={
                    "answers": answers,
                    "score": None,
                    "is_passed": None,
                    "graded_at": None,
                    "status": ExamSubmission.STATUS_DRAFT,
                    "draft_saved_at": saved_at,
                },
            )
        )
        if is_submission_submitted(submission):
            return error_response(msg="作业已提交，不能更新草稿", code=403)
        if not created:
            submission.answers = answers
            submission.score = None
            submission.is_passed = None
            submission.graded_at = None
            submission.status = ExamSubmission.STATUS_DRAFT
            submission.draft_saved_at = saved_at
            submission.save(
                update_fields=[
                    "answers",
                    "score",
                    "is_passed",
                    "graded_at",
                    "status",
                    "draft_saved_at",
                ]
            )

    return success_response(
        data={
            "submission_id": submission.id,
            "saved": True,
            "answer_count": count_saved_answers(answers),
            "saved_at": saved_at.isoformat(),
        },
        msg="草稿已保存",
    )


def build_exam_draft_payload(submission: ExamSubmission | None) -> dict[str, object]:
    """构建学生端考试草稿读取响应。"""
    if not submission:
        return {
            "submitted": False,
            "has_draft": False,
            "answers": {},
            "answer_count": 0,
            "saved_at": None,
        }
    if is_submission_submitted(submission):
        return {
            "submission_id": submission.id,
            "submitted": True,
            "has_draft": False,
            "answers": {},
            "answer_count": 0,
            "saved_at": submission.submitted_at.isoformat() if submission.submitted_at else None,
        }
    if not is_submission_draft(submission):
        return {
            "submitted": False,
            "has_draft": False,
            "answers": {},
            "answer_count": 0,
            "saved_at": None,
        }
    answers = submission.answers or {}
    saved_at = draft_saved_at(submission)
    return {
        "submission_id": submission.id,
        "submitted": False,
        "has_draft": True,
        "answers": answers,
        "answer_count": count_saved_answers(answers),
        "saved_at": saved_at.isoformat() if saved_at else None,
    }


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsStudent])
def exam_statistics(request, exam_id):
    """获取考试统计数据（学生视角）。"""
    try:
        exam = Exam.objects.get(id=exam_id)
    except Exam.DoesNotExist:
        return error_response(msg="作业不存在", code=404)
    my_submission = submitted_submissions(ExamSubmission.objects.filter(exam=exam, user=request.user)).first()
    all_submissions = submitted_submissions(ExamSubmission.objects.filter(exam=exam))
    average_score = all_submissions.aggregate(avg=models.Avg("score"))["avg"] or 0
    rank = all_submissions.filter(score__gt=my_submission.score).count() + 1 if my_submission else 0
    return success_response(data={
        "my_score": float(my_submission.score) if my_submission else None,
        "average_score": round(float(average_score), 1),
        "total_submissions": all_submissions.count(),
        "my_rank": rank,
    })
