"""教师端成绩详情和统计分析 helper。"""

from __future__ import annotations

from exams.models import ExamQuestion, ExamSubmission
from exams.api.teacher.helpers import _normalize_choice_answer_set

MANUAL_SCORE_KEY = "__manual_scores__"
MANUAL_FEEDBACK_KEY = "__manual_feedback__"
SUBJECTIVE_QUESTION_TYPES = {"short_answer", "essay", "fill_blank", "fill", "code"}


def build_submission_result(submission: ExamSubmission) -> dict[str, object]:
    """构建成绩列表中的单条提交摘要。"""
    return {
        "submission_id": submission.id,
        "user_id": submission.user.id,
        "username": submission.user.username,
        "real_name": submission.user.real_name or "",
        "score": float(submission.score),
        "is_passed": submission.is_passed,
        "submitted_at": submission.submitted_at.isoformat(),
        "graded_at": submission.graded_at.isoformat() if submission.graded_at else None,
    }


def build_teacher_question_detail(
    exam_question: ExamQuestion,
    answers: dict[str, object],
) -> dict[str, object]:
    """构建教师查看学生作业时的单题详情。"""
    question = exam_question.question
    student_answer = answers.get(str(question.id), "")
    correct_answer = extract_question_answer(question.answer)
    max_score = float(exam_question.score)
    manual_score = get_manual_score(answers, question.id)
    feedback = get_manual_feedback(answers, question.id)
    has_manual_score = manual_score is not None
    is_subjective = question.question_type in SUBJECTIVE_QUESTION_TYPES
    auto_correct = is_teacher_answer_correct(
        question.question_type,
        student_answer,
        correct_answer,
    )
    earned_score = manual_score if has_manual_score else (max_score if auto_correct else 0)
    is_correct = earned_score >= max_score if has_manual_score else auto_correct
    return {
        "question_id": question.id,
        "content": question.content,
        "question_type": question.question_type,
        "options": question.options,
        "correct_answer": correct_answer,
        "student_answer": student_answer,
        "is_correct": is_correct,
        "score": earned_score,
        "max_score": max_score,
        "manual_score": manual_score,
        "manual_feedback": feedback,
        "needs_manual_review": is_subjective and not has_manual_score,
    }


def get_manual_score(answers: dict[str, object], question_id: int) -> float | None:
    """读取教师人工批改单题分数。"""
    manual_scores = answers.get(MANUAL_SCORE_KEY)
    if not isinstance(manual_scores, dict):
        return None
    raw_score = manual_scores.get(str(question_id))
    if raw_score in (None, ""):
        return None
    try:
        return float(raw_score)
    except (TypeError, ValueError):
        return None


def get_manual_feedback(answers: dict[str, object], question_id: int) -> str:
    """读取教师人工批改单题评语。"""
    manual_feedback = answers.get(MANUAL_FEEDBACK_KEY)
    if not isinstance(manual_feedback, dict):
        return ""
    return str(manual_feedback.get(str(question_id), "") or "")


def calculate_submission_total_score(
    exam_questions,
    answers: dict[str, object],
) -> float:
    """按人工分优先、自动分兜底重新计算提交总分。"""
    return sum(
        float(build_teacher_question_detail(exam_question, answers)["score"])
        for exam_question in exam_questions.order_by("order")
    )


def extract_question_answer(answer_payload: object) -> object:
    """兼容直接答案和 {'answer': value} 两种题库答案结构。"""
    if isinstance(answer_payload, dict):
        return answer_payload.get("answer", answer_payload)
    return answer_payload


def is_teacher_answer_correct(
    question_type: str,
    student_answer: object,
    correct_answer: object,
) -> bool:
    """按教师端历史规则判断答案是否正确。"""
    if question_type in ["single_choice", "true_false"]:
        return student_answer == correct_answer
    if question_type == "multiple_choice":
        correct_set = _normalize_choice_answer_set(correct_answer)
        student_set = _normalize_choice_answer_set(student_answer)
        return correct_set == student_set
    return normalized_answer_text(student_answer) == normalized_answer_text(correct_answer)


def normalized_answer_text(answer: object) -> str:
    """归一化非选择题答案文本。"""
    return str(answer).strip().lower()


def build_score_distribution(scores: list[object]) -> dict[str, int]:
    """按固定分段统计成绩分布。"""
    score_distribution = {
        "0-59": 0,
        "60-69": 0,
        "70-79": 0,
        "80-89": 0,
        "90-100": 0,
    }
    for score in scores:
        score_distribution[_score_bucket(float(score))] += 1
    return score_distribution


def _score_bucket(score: float) -> str:
    """定位成绩分段。"""
    if score < 60:
        return "0-59"
    if score < 70:
        return "60-69"
    if score < 80:
        return "70-79"
    if score < 90:
        return "80-89"
    return "90-100"


def build_question_analysis(
    exam_questions,
    submissions: list[ExamSubmission],
) -> list[dict[str, object]]:
    """统计每道题的正确率。"""
    total_submissions = len(submissions)
    return [
        build_single_question_analysis(exam_question, submissions, total_submissions)
        for exam_question in exam_questions.order_by("order")
    ]


def build_single_question_analysis(
    exam_question: ExamQuestion,
    submissions: list[ExamSubmission],
    total_submissions: int,
) -> dict[str, object]:
    """构建单道题正确率分析。"""
    question = exam_question.question
    correct_answer = extract_question_answer(question.answer)
    correct_count = 0
    total_score = 0.0
    for submission in submissions:
        detail = build_teacher_question_detail(exam_question, submission.answers or {})
        total_score += float(detail["score"])
        if detail["is_correct"]:
            correct_count += 1
    accuracy = correct_count / total_submissions if total_submissions > 0 else 0
    return {
        "question_id": question.id,
        "content": truncate_question_content(question.content),
        "accuracy": round(accuracy, 3),
        "correct_count": correct_count,
        "total_count": total_submissions,
        "avg_score": round(total_score / total_submissions, 2) if total_submissions else 0,
        "max_score": float(exam_question.score),
    }


def is_teacher_analysis_answer_correct(
    question_type: str,
    student_answer: object,
    correct_answer: object,
) -> bool:
    """按原统计逻辑判断正确率，非选择题空答不计正确。"""
    if question_type not in ["single_choice", "true_false", "multiple_choice"] and student_answer is None:
        return False
    return is_teacher_answer_correct(question_type, student_answer, correct_answer)


def truncate_question_content(content: str) -> str:
    """教师统计页只展示题干摘要。"""
    return content[:50] + "..." if len(content) > 50 else content
