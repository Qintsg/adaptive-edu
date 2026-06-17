#!/user/bin/env python
# -*- coding: UTF-8 -*-
'''
学生端 AI 长任务 WebSocket 执行器。
@Project : adaptive-edu
@File : task_runner.py
@Author : Qintsg
@Date : 2026-06-17 00:00
'''

from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Any

from assessments.models import AbilityScore, AssessmentStatus
from common.core.logging_utils import build_log_message
from common.neo4j.service import Neo4jUnavailableError
from courses.models import Course
from exams.models import Exam, ExamQuestion, ExamSubmission, FeedbackReport
from exams.services.submission_state import submitted_submissions
from knowledge.models import KnowledgePoint
from platform_ai.llm import llm_facade
from users.profiles.services import get_learner_profile_service

from ai_services.services.ai_meta import attach_ai_meta, attach_degraded_ai_meta
from ai_services.api.student.rag_support import (
    build_path_constraints,
    plan_student_path,
)
from ai_services.services.agent import LearningPackageService, resolve_student_course

logger = logging.getLogger(__name__)

SUPPORTED_AI_TASK_TYPES = {
    "learning_package",
    "path_planning",
    "profile_analysis",
    "feedback_report",
}

TASK_STAGE_PLANS: dict[str, list[dict[str, object]]] = {
    "learning_package": [
        {"stage": "profile", "status": "running", "percent": 15, "message": "读取学习画像与课程上下文"},
        {"stage": "knowledge", "status": "running", "percent": 35, "message": "检索课程知识点与资源证据"},
        {"stage": "generation", "status": "running", "percent": 62, "message": "生成个性化学习资源包"},
        {"stage": "quality", "status": "running", "percent": 82, "message": "校验证据、结构与资源类型覆盖"},
        {"stage": "path", "status": "running", "percent": 96, "message": "生成学习路径绑定建议"},
    ],
    "path_planning": [
        {"stage": "context", "status": "running", "percent": 20, "message": "读取掌握度、画像和路径约束"},
        {"stage": "graph", "status": "running", "percent": 55, "message": "调用 Neo4j GraphRAG 规划学习路径"},
        {"stage": "result", "status": "running", "percent": 90, "message": "整理路径节点与规划理由"},
    ],
    "profile_analysis": [
        {"stage": "assessment", "status": "running", "percent": 20, "message": "校验测评与能力画像输入"},
        {"stage": "mastery", "status": "running", "percent": 55, "message": "汇总掌握度、能力和学习习惯"},
        {"stage": "profile", "status": "running", "percent": 90, "message": "生成学习画像分析"},
    ],
    "feedback_report": [
        {"stage": "submission", "status": "running", "percent": 20, "message": "读取作业提交和批改结果"},
        {"stage": "analysis", "status": "running", "percent": 60, "message": "分析错题、得分和后续任务"},
        {"stage": "result", "status": "running", "percent": 90, "message": "生成反馈报告摘要"},
    ],
}


@dataclass(frozen=True)
class AITaskExecutionResult:
    """
    AI 长任务执行结果。

    :param result: 任务业务结果。
    :param progress_events: 可回放的进度事件。
    :param message: 完成提示。
    """

    result: dict[str, Any]
    progress_events: list[dict[str, Any]]
    message: str = "AI 任务已完成"


class AITaskValidationError(Exception):
    """AI 任务参数或业务前置校验失败。"""

    def __init__(
        self,
        message: str,
        *,
        status_code: int = 400,
        error_code: str = "AI_TASK_VALIDATION_ERROR",
        errors: dict[str, object] | None = None,
    ) -> None:
        """
        初始化任务校验错误。

        :param message: 用户可读错误。
        :param status_code: HTTP/WS 对齐状态码。
        :param error_code: 稳定错误类型。
        :param errors: 结构化错误详情。
        :return: None。
        """
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.error_code = error_code
        self.errors = errors or {}


def get_task_stage_plan(task_type: str) -> list[dict[str, object]]:
    """
    获取任务的可展示阶段计划。

    :param task_type: AI 任务类型。
    :return: 阶段事件列表。
    """
    return [dict(event) for event in TASK_STAGE_PLANS.get(task_type, [])]


def execute_ai_task(
    *,
    user: object,
    task_type: str,
    params: dict[str, Any],
) -> AITaskExecutionResult:
    """
    执行统一 AI 任务。

    :param user: 当前 WebSocket 用户。
    :param task_type: 任务类型。
    :param params: 任务参数。
    :return: 执行结果。
    :raises AITaskValidationError: 参数或业务前置条件不满足。
    """
    normalized_task_type = str(task_type or "").strip()
    if normalized_task_type not in SUPPORTED_AI_TASK_TYPES:
        raise AITaskValidationError(
            "不支持的 AI 任务类型",
            status_code=400,
            error_code="UNSUPPORTED_AI_TASK_TYPE",
            errors={"task_type": normalized_task_type},
        )

    normalized_params = dict(params or {})
    handlers = {
        "learning_package": _execute_learning_package,
        "path_planning": _execute_path_planning,
        "profile_analysis": _execute_profile_analysis,
        "feedback_report": _execute_feedback_report,
    }
    result = handlers[normalized_task_type](user, normalized_params)
    progress_events = _normalize_progress_events(normalized_task_type, result)
    return AITaskExecutionResult(result=result, progress_events=progress_events)


def _execute_learning_package(user: object, params: dict[str, Any]) -> dict[str, Any]:
    """
    执行 A3 学习资源包任务。

    :param user: 当前学生。
    :param params: 任务参数。
    :return: 学习包结果。
    """
    course = _resolve_student_course_or_raise(user, params.get("course_id"))
    target = str(params.get("target") or "").strip()
    knowledge_point_id = params.get("knowledge_point_id")
    if not target and not knowledge_point_id:
        raise AITaskValidationError("请输入学习目标或选择知识点")
    if len(target) > 1000:
        raise AITaskValidationError("学习目标过长，请控制在 1000 字以内")
    _validate_knowledge_point(course, knowledge_point_id)

    profile = params.get("profile") or {}
    if not isinstance(profile, dict):
        raise AITaskValidationError("profile 参数必须是对象")

    resource_types = params.get("resource_types")
    if resource_types is not None and not isinstance(resource_types, list):
        raise AITaskValidationError("resource_types 参数必须是数组")

    return LearningPackageService(user, course).generate_learning_package(
        target=target,
        knowledge_point_id=knowledge_point_id,
        profile=profile,
        resource_types=resource_types,
    )


def _execute_path_planning(user: object, params: dict[str, Any]) -> dict[str, Any]:
    """
    执行 GraphRAG 学习路径规划任务。

    :param user: 当前学生。
    :param params: 任务参数。
    :return: 路径规划结果。
    """
    course = _resolve_student_course_or_raise(user, params.get("course_id"))
    payload, error = plan_student_path(
        user=user,
        course=course,
        course_id=course.id,
        target=params.get("target", ""),
        constraints=build_path_constraints(
            user,
            course.id,
            params.get("constraints", {}),
        ),
    )
    if error:
        raise AITaskValidationError(
            error,
            status_code=500,
            error_code="PATH_PLANNING_FAILED",
        )
    return payload or {"reason": "", "suggested_nodes": []}


def _execute_profile_analysis(user: object, params: dict[str, Any]) -> dict[str, Any]:
    """
    执行学习画像分析任务。

    :param user: 当前学生。
    :param params: 任务参数。
    :return: 画像分析结果。
    """
    course = _resolve_student_course_or_raise(user, params.get("course_id"))
    status = AssessmentStatus.objects.filter(user=user, course=course).first()
    has_ability = AbilityScore.objects.filter(user=user, course=course).exists()
    if not has_ability or not (status and status.knowledge_done):
        raise AITaskValidationError("请先完成测评后再获取AI分析")

    service = get_learner_profile_service(user)
    try:
        result = service.generate_profile_for_course(
            int(course.id),
            force_refresh=_normalize_bool(params.get("refresh")),
        )
    except Neo4jUnavailableError:
        raise
    except Exception as exc:  # noqa: BLE001
        logger.error(
            build_log_message(
                "ai_task.profile_analysis.fail",
                user_id=getattr(user, "id", None),
                course_id=course.id,
                error=exc,
            )
        )
        raise AITaskValidationError(
            "AI 分析服务暂时不可用",
            status_code=500,
            error_code="PROFILE_ANALYSIS_FAILED",
        ) from exc
    if not result.get("success", False):
        raise AITaskValidationError(
            str(result.get("error") or "AI 分析服务暂时不可用"),
            status_code=500,
            error_code="PROFILE_ANALYSIS_FAILED",
        )
    return result


def _execute_feedback_report(user: object, params: dict[str, Any]) -> dict[str, Any]:
    """
    执行作业反馈报告任务。

    :param user: 当前学生。
    :param params: 任务参数。
    :return: 反馈报告结果。
    """
    exam_id = params.get("exam_id")
    if not exam_id:
        raise AITaskValidationError("缺少 exam_id 参数")
    try:
        exam = Exam.objects.get(id=exam_id)
        submission = submitted_submissions(
            ExamSubmission.objects.filter(exam=exam, user=user)
        ).get()
    except (Exam.DoesNotExist, ExamSubmission.DoesNotExist) as exc:
        raise AITaskValidationError(
            "作业或提交记录不存在",
            status_code=404,
            error_code="FEEDBACK_REPORT_NOT_FOUND",
        ) from exc

    report = FeedbackReport.objects.filter(exam=exam, user=user).first()
    if report and report.status == "completed":
        return attach_ai_meta({
            "status": report.status,
            "overview": report.overview,
            "analysis": report.analysis,
            "recommendations": report.recommendations,
            "next_tasks": report.next_tasks,
            "conclusion": report.conclusion,
        })

    mistakes = _build_feedback_mistakes(exam, submission)
    fallback = {
        "status": "completed",
        "overview": {
            "score": float(submission.score),
            "total_score": float(exam.total_score),
            "passed": submission.is_passed,
        },
        "analysis": mistakes,
        "recommendations": ["优先复习错题对应知识点", "完成一轮针对性练习"],
        "next_tasks": ["回看本次错题解析", "完成学习路径中的下一个节点"],
        "conclusion": "已生成基础反馈，请结合知识图谱和学习路径继续巩固。",
    }
    if llm_facade.is_available:
        result = llm_facade.generate_feedback_report(
            exam_info={"title": exam.title, "type": exam.exam_type},
            score=float(submission.score),
            total_score=float(exam.total_score),
            mistakes=mistakes,
            kt_predictions=None,
        )
        fallback["recommendations"] = result.get("recommendations") or fallback["recommendations"]
        fallback["next_tasks"] = result.get("next_tasks") or fallback["next_tasks"]
        fallback["conclusion"] = result.get("conclusion") or fallback["conclusion"]
        result_meta = result.get("ai_meta", {})
        return attach_ai_meta(
            fallback,
            degraded=bool(result_meta.get("degraded", False)) if isinstance(result_meta, dict) else False,
            degrade_reason=str(result_meta.get("degrade_reason", "")) if isinstance(result_meta, dict) else "",
        )
    return attach_degraded_ai_meta(fallback, reason="no_llm_key")


def _resolve_student_course_or_raise(user: object, course_id: object) -> Course:
    """
    解析学生课程上下文，失败时抛出统一任务错误。

    :param user: 当前用户。
    :param course_id: 课程 ID。
    :return: 课程模型。
    """
    access_result = resolve_student_course(user, course_id)
    if access_result.course is None:
        raise AITaskValidationError(
            access_result.error_message,
            status_code=access_result.status_code,
            error_code="COURSE_ACCESS_DENIED" if access_result.status_code == 403 else "COURSE_ACCESS_INVALID",
        )
    return access_result.course


def _validate_knowledge_point(course: Course, knowledge_point_id: object) -> None:
    """
    校验可选知识点归属。

    :param course: 当前课程。
    :param knowledge_point_id: 知识点 ID。
    :return: None。
    """
    if not knowledge_point_id:
        return
    try:
        parsed_point_id = int(knowledge_point_id)
    except (TypeError, ValueError) as exc:
        raise AITaskValidationError("knowledge_point_id 参数格式错误") from exc
    if not KnowledgePoint.objects.filter(id=parsed_point_id, course=course).exists():
        raise AITaskValidationError(
            "知识点不存在或不属于当前课程",
            status_code=404,
            error_code="KNOWLEDGE_POINT_NOT_FOUND",
        )


def _build_feedback_mistakes(exam: Exam, submission: ExamSubmission) -> list[dict[str, Any]]:
    """
    构造反馈报告错题摘要。

    :param exam: 作业。
    :param submission: 学生提交。
    :return: 错题列表。
    """
    mistakes: list[dict[str, Any]] = []
    answers = submission.answers or {}
    for exam_question in ExamQuestion.objects.filter(exam=exam).select_related("question"):
        question = exam_question.question
        correct_answer = (
            question.answer.get("answer", question.answer)
            if isinstance(question.answer, dict)
            else question.answer
        )
        student_answer = answers.get(str(question.id))
        if student_answer == correct_answer:
            continue
        mistakes.append(
            {
                "question": question.content,
                "student_answer": student_answer,
                "correct_answer": correct_answer,
                "analysis": question.analysis or "",
            }
        )
    return mistakes


def _normalize_progress_events(
    task_type: str,
    result: dict[str, Any],
) -> list[dict[str, Any]]:
    """
    规整任务完成后的进度事件。

    :param task_type: 任务类型。
    :param result: 任务结果。
    :return: 可回放进度事件。
    """
    progress_events = result.get("progress_events")
    if isinstance(progress_events, list) and progress_events:
        return [
            dict(event)
            for event in progress_events
            if isinstance(event, dict)
        ]
    return [
        {
            **event,
            "status": "completed",
            "percent": 100 if index == len(TASK_STAGE_PLANS.get(task_type, [])) - 1 else event.get("percent", 0),
        }
        for index, event in enumerate(TASK_STAGE_PLANS.get(task_type, []))
    ]


def _normalize_bool(value: object) -> bool:
    """
    将前端布尔输入规整为 bool。

    :param value: 原始值。
    :return: 布尔值。
    """
    if isinstance(value, bool):
        return value
    if isinstance(value, str):
        return value.strip().lower() in {"1", "true", "yes", "y"}
    return bool(value)


__all__ = [
    "AITaskExecutionResult",
    "AITaskValidationError",
    "SUPPORTED_AI_TASK_TYPES",
    "execute_ai_task",
    "get_task_stage_plan",
]
