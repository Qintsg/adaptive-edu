#!/user/bin/env python
# -*- coding: UTF-8 -*-
'''
教师端题库导入预览与确认支撑。
@Project : adaptive-edu
@File : question_import_support.py
@Author : Qintsg
@Date : 2026-06-16 00:00
'''

from __future__ import annotations

import csv
import io
import json
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from django.db import transaction
from django.db.models import QuerySet
from django.utils.html import strip_tags

from assessments.models import Question
from courses.models import Course
from knowledge.models import KnowledgePoint
from tools.common import clean_nan, safe_float
from tools.question_import import (
    QuestionPayload,
    build_json_question_payload,
    build_question_import_context,
    create_question_from_payload,
    iter_excel_question_payloads,
    link_question_knowledge_points,
    open_question_bank_workbook,
)
from tools.question_import.answers import build_excel_answer, normalize_true_false_options
from tools.question_import.excel import DIFFICULTY_MAP, TYPE_MAP
from tools.question_import.knowledge import normalize_knowledge_point_names
from tools.question_import.text import strip_import_text


VALID_QUESTION_TYPES = {choice[0] for choice in Question.QUESTION_TYPES}
VALID_DIFFICULTIES = {choice[0] for choice in Question.DIFFICULTY_CHOICES}
CHOICE_QUESTION_TYPES = {"single_choice", "multiple_choice"}
SUPPORTED_EXTENSIONS = {".json", ".csv", ".xlsx", ".xls"}


@dataclass
class QuestionImportRow:
    """单行题库导入预览记录。"""

    row_no: int
    payload: QuestionPayload | None
    duplicate: bool = False
    matched_knowledge_points: list[str] = field(default_factory=list)
    unmatched_knowledge_points: list[str] = field(default_factory=list)
    messages: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)


@dataclass
class QuestionImportPlan:
    """题库导入预览与确认计划。"""

    source_name: str
    rows: list[QuestionImportRow]


def normalize_bool_flag(value: object) -> bool:
    """
    解析 multipart 或 JSON 中的布尔确认标记。

    :param value: 原始标记值。
    :return: 是否为真。
    """
    return str(value).lower() in {"1", "true", "yes", "on"}


def build_question_import_plan(file_obj: object, course: Course) -> QuestionImportPlan:
    """
    从上传文件构造题库导入计划。

    :param file_obj: Django 上传文件对象。
    :param course: 目标课程。
    :return: 导入计划。
    :raises ValueError: 文件格式或结构不合法时抛出。
    """
    source_name = str(getattr(file_obj, "name", "question-bank"))
    extension = Path(source_name).suffix.lower()
    if extension not in SUPPORTED_EXTENSIONS:
        raise ValueError("仅支持 .json / .csv / .xlsx / .xls 文件")

    payloads = parse_question_payloads(file_obj, extension)
    existing_contents = set(
        Question.objects.filter(course=course).values_list("content", flat=True)
    )
    knowledge_points = list(KnowledgePoint.objects.filter(course=course).only("id", "name"))
    rows = [
        build_import_row(index + 1, payload, existing_contents, knowledge_points)
        for index, payload in enumerate(payloads)
    ]
    return QuestionImportPlan(source_name=source_name, rows=rows)


def parse_question_payloads(file_obj: object, extension: str) -> list[QuestionPayload | None]:
    """
    根据扩展名解析题库上传文件。

    :param file_obj: 上传文件对象。
    :param extension: 文件扩展名。
    :return: 标准题目载荷列表，空行会保留为 None 以便行号反馈。
    """
    if extension == ".json":
        return parse_json_question_payloads(file_obj)
    if extension == ".csv":
        return parse_csv_question_payloads(file_obj)
    return parse_excel_question_payloads(file_obj)


def parse_json_question_payloads(file_obj: object) -> list[QuestionPayload | None]:
    """
    解析 JSON 题库文件。

    :param file_obj: 上传文件对象。
    :return: 题目载荷列表。
    """
    raw_bytes = read_uploaded_bytes(file_obj)
    payload = json.loads(raw_bytes.decode("utf-8-sig"))
    if not isinstance(payload, Mapping):
        raise ValueError("题库 JSON 必须是对象")
    questions = payload.get("questions")
    if not isinstance(questions, list):
        raise ValueError("题库 JSON 缺少 questions(list)")
    return [
        build_json_question_payload(raw_question) if isinstance(raw_question, Mapping) else None
        for raw_question in questions
    ]


def parse_csv_question_payloads(file_obj: object) -> list[QuestionPayload | None]:
    """
    解析 CSV 题库文件。

    :param file_obj: 上传文件对象。
    :return: 题目载荷列表。
    """
    content = read_uploaded_bytes(file_obj).decode("utf-8-sig")
    reader = csv.DictReader(io.StringIO(content))
    return [
        build_csv_question_payload(row)
        for row in reader
    ]


def parse_excel_question_payloads(file_obj: object) -> list[QuestionPayload | None]:
    """
    解析 Excel 题库文件。

    :param file_obj: 上传文件对象。
    :return: 题目载荷列表。
    """
    try:
        import pandas as pd
    except ImportError as error:
        raise RuntimeError("请先安装 pandas openpyxl") from error

    reset_uploaded_file(file_obj)
    workbook = open_question_bank_workbook(file_obj, pd)
    return list(iter_excel_question_payloads(
        workbook,
        pd,
        for_initial_assessment=False,
    ))


def read_uploaded_bytes(file_obj: object) -> bytes:
    """
    读取上传文件字节，并尽量复位文件指针。

    :param file_obj: 上传文件对象。
    :return: 文件内容字节。
    """
    reset_uploaded_file(file_obj)
    reader = getattr(file_obj, "read", None)
    if not callable(reader):
        raise TypeError("上传文件无法读取")
    content = reader()
    reset_uploaded_file(file_obj)
    return content if isinstance(content, bytes) else bytes(content)


def reset_uploaded_file(file_obj: object) -> None:
    """
    尝试复位上传文件指针。

    :param file_obj: 上传文件对象。
    :return: None。
    """
    seeker = getattr(file_obj, "seek", None)
    if callable(seeker):
        seeker(0)


def build_csv_question_payload(row: Mapping[str, object]) -> QuestionPayload | None:
    """
    将 CSV 行转换为标准题目载荷。

    :param row: CSV DictReader 行。
    :return: 题目载荷；空题干行返回 None。
    """
    normalized_row = {str(key).strip(): value for key, value in row.items()}
    content = normalize_import_cell(
        first_present(normalized_row, "content", "题干", "题目内容", "题目")
    )
    if not content:
        return None

    question_type = normalize_question_type(first_present(
        normalized_row,
        "question_type",
        "type",
        "题型",
        "题目类型",
    ))
    difficulty = normalize_difficulty(first_present(normalized_row, "difficulty", "难度", "难易度"))
    raw_options = build_csv_options(normalized_row)
    answer_text = normalize_import_cell(first_present(
        normalized_row,
        "correct_answer",
        "answer",
        "答案",
        "正确答案",
    ))
    return QuestionPayload(
        content=content,
        question_type=question_type,
        options=normalize_true_false_options(question_type, raw_options),
        answer=build_excel_answer(question_type, answer_text),
        analysis=normalize_import_cell(first_present(normalized_row, "analysis", "解析", "答案解析")),
        difficulty=difficulty,
        score=safe_float(first_present(normalized_row, "score", "分值", "建议分数"), 1.0),
        chapter=normalize_import_cell(first_present(normalized_row, "chapter", "章节", "目录")) or None,
        knowledge_point_names=normalize_knowledge_point_names(first_present(
            normalized_row,
            "knowledge_point_name",
            "knowledge_points",
            "知识点",
            "知识点名称",
        )),
    )


def build_csv_options(row: Mapping[str, object]) -> list[dict[str, str]]:
    """
    从 CSV 行提取选项列表。

    :param row: CSV 行。
    :return: 选项列表。
    """
    options: list[dict[str, str]] = []
    for index in range(26):
        letter = chr(ord("A") + index)
        option_text = normalize_import_cell(first_present(
            row,
            f"option_{letter.lower()}",
            f"option_{letter}",
            f"选项{letter}",
            letter,
        ))
        if option_text:
            options.append({"label": letter, "value": letter, "content": option_text})
    return options


def first_present(row: Mapping[str, object], *keys: str) -> object:
    """
    返回第一项存在且非空的字段。

    :param row: 行数据。
    :param keys: 候选字段名。
    :return: 原始字段值。
    """
    for key in keys:
        value = row.get(key)
        if value not in (None, ""):
            return value
    return ""


def normalize_import_cell(value: object) -> str:
    """
    归一化导入单元格文本。

    :param value: 原始单元格值。
    :return: 清洗后的文本。
    """
    cleaned = clean_nan(value)
    return str(strip_import_text(cleaned) or "")


def normalize_question_type(value: object) -> str:
    """
    归一化题型文本。

    :param value: 原始题型。
    :return: 系统题型枚举。
    """
    text = normalize_import_cell(value)
    if text in VALID_QUESTION_TYPES:
        return text
    return TYPE_MAP.get(text, "single_choice")


def normalize_difficulty(value: object) -> str:
    """
    归一化难度文本。

    :param value: 原始难度。
    :return: 系统难度枚举。
    """
    text = normalize_import_cell(value)
    if text in VALID_DIFFICULTIES:
        return text
    return DIFFICULTY_MAP.get(text, "medium")


def build_import_row(
    row_no: int,
    payload: QuestionPayload | None,
    existing_contents: set[str],
    knowledge_points: list[KnowledgePoint],
) -> QuestionImportRow:
    """
    构造单行预览与错误信息。

    :param row_no: 行号。
    :param payload: 题目载荷。
    :param existing_contents: 已有题干集合。
    :param knowledge_points: 课程知识点集合。
    :return: 单行导入记录。
    """
    row = QuestionImportRow(row_no=row_no, payload=payload)
    if payload is None:
        row.messages.append("题干不能为空或行结构无法识别")
        return row

    row.messages.extend(validate_question_payload(payload))
    row.duplicate = payload.content in existing_contents
    matched_names, unmatched_names = resolve_import_point_names(payload.knowledge_point_names, knowledge_points)
    row.matched_knowledge_points = matched_names
    row.unmatched_knowledge_points = unmatched_names
    if unmatched_names:
        row.warnings.append(f"未匹配知识点：{'、'.join(unmatched_names)}")
    return row


def validate_question_payload(payload: QuestionPayload) -> list[str]:
    """
    校验标准题目载荷。

    :param payload: 题目载荷。
    :return: 错误消息列表。
    """
    messages: list[str] = []
    if not payload.content:
        messages.append("题干不能为空")
    if payload.question_type not in VALID_QUESTION_TYPES:
        messages.append(f"不支持的题型：{payload.question_type}")
    if payload.difficulty not in VALID_DIFFICULTIES:
        messages.append(f"不支持的难度：{payload.difficulty}")
    if not has_answer_payload(payload.answer):
        messages.append("正确答案不能为空")
    if payload.question_type in CHOICE_QUESTION_TYPES and len(payload.options) < 2:
        messages.append("选择题至少需要 2 个选项")
    if payload.score <= 0:
        messages.append("分值必须大于 0")
    return messages


def has_answer_payload(answer: Mapping[str, object]) -> bool:
    """
    判断答案载荷是否包含有效答案。

    :param answer: 答案载荷。
    :return: 是否有效。
    """
    if answer.get("answer") not in (None, ""):
        return True
    answers = answer.get("answers")
    return isinstance(answers, list) and any(item not in (None, "") for item in answers)


def resolve_import_point_names(
    point_names: Iterable[str],
    knowledge_points: list[KnowledgePoint],
) -> tuple[list[str], list[str]]:
    """
    将导入知识点名称拆分为已匹配和未匹配。

    :param point_names: 导入文件中的知识点名称。
    :param knowledge_points: 课程知识点集合。
    :return: 已匹配名称与未匹配名称。
    """
    matched: list[str] = []
    unmatched: list[str] = []
    point_lookup = {point.name: point for point in knowledge_points}
    lower_lookup = {point.name.lower().strip(): point for point in knowledge_points}
    for point_name in point_names:
        normalized_name = point_name.strip()
        if not normalized_name:
            continue
        if normalized_name in point_lookup or normalized_name.lower() in lower_lookup:
            matched.append(normalized_name)
            continue
        unmatched.append(normalized_name)
    return matched, unmatched


def build_question_import_response(plan: QuestionImportPlan) -> dict[str, object]:
    """
    构造教师端导入预览响应。

    :param plan: 导入计划。
    :return: API 响应 data。
    """
    preview = build_question_import_preview(plan)
    return {
        "preview": preview,
        "confirm_required": True,
    }


def build_question_import_preview(plan: QuestionImportPlan) -> dict[str, object]:
    """
    构造题库导入预览对象。

    :param plan: 导入计划。
    :return: 前端可消费的预览对象。
    """
    valid_rows = [row for row in plan.rows if row.payload is not None and not row.messages]
    duplicate_rows = [row for row in plan.rows if row.duplicate]
    row_errors = build_question_import_errors(plan.rows)
    return {
        "source_name": plan.source_name,
        "row_count": len(plan.rows),
        "valid_count": len(valid_rows),
        "duplicate_count": len(duplicate_rows),
        "error_count": len(row_errors),
        "warning_count": sum(len(row.warnings) for row in plan.rows),
        "type_summary": build_type_summary(plan.rows),
        "difficulty_summary": build_difficulty_summary(plan.rows),
        "preview_rows": [serialize_question_import_row(row) for row in plan.rows[:50]],
        "row_errors": row_errors,
        "can_confirm": bool(plan.rows) and not row_errors,
    }


def build_question_import_errors(rows: list[QuestionImportRow]) -> list[dict[str, object]]:
    """
    构造逐行错误报告。

    :param rows: 导入行。
    :return: 错误列表。
    """
    errors: list[dict[str, object]] = []
    for row in rows:
        for message in row.messages:
            errors.append({
                "row_no": row.row_no,
                "scope": "question",
                "message": message,
            })
    return errors


def serialize_question_import_row(row: QuestionImportRow) -> dict[str, object]:
    """
    序列化单行预览记录。

    :param row: 导入行。
    :return: 预览行。
    """
    payload = row.payload
    if payload is None:
        return {
            "row_no": row.row_no,
            "content": "",
            "question_type": "",
            "difficulty": "",
            "score": None,
            "answer": "",
            "knowledge_points": [],
            "matched_knowledge_points": [],
            "unmatched_knowledge_points": [],
            "warnings": row.warnings,
            "duplicate": False,
            "status": "error",
        }
    return {
        "row_no": row.row_no,
        "content": strip_tags(payload.content)[:120],
        "question_type": payload.question_type,
        "difficulty": payload.difficulty,
        "score": payload.score,
        "answer": format_answer_preview(payload.answer),
        "knowledge_points": payload.knowledge_point_names,
        "matched_knowledge_points": row.matched_knowledge_points,
        "unmatched_knowledge_points": row.unmatched_knowledge_points,
        "warnings": row.warnings,
        "duplicate": row.duplicate,
        "status": "error" if row.messages else ("duplicate" if row.duplicate else "ready"),
    }


def format_answer_preview(answer: Mapping[str, object]) -> str:
    """
    格式化答案预览。

    :param answer: 答案载荷。
    :return: 答案文本。
    """
    if answer.get("answer") not in (None, ""):
        return str(answer.get("answer"))
    answers = answer.get("answers")
    if isinstance(answers, list):
        return "、".join(str(item) for item in answers if item not in (None, ""))
    return ""


def build_type_summary(rows: list[QuestionImportRow]) -> dict[str, int]:
    """
    汇总题型数量。

    :param rows: 导入行。
    :return: 题型计数字典。
    """
    return build_payload_field_summary(rows, "question_type")


def build_difficulty_summary(rows: list[QuestionImportRow]) -> dict[str, int]:
    """
    汇总难度数量。

    :param rows: 导入行。
    :return: 难度计数字典。
    """
    return build_payload_field_summary(rows, "difficulty")


def build_payload_field_summary(rows: list[QuestionImportRow], field_name: str) -> dict[str, int]:
    """
    按载荷字段计数。

    :param rows: 导入行。
    :param field_name: 字段名。
    :return: 计数字典。
    """
    summary: dict[str, int] = {}
    for row in rows:
        if row.payload is None:
            continue
        value = str(getattr(row.payload, field_name, "") or "")
        if value:
            summary[value] = summary.get(value, 0) + 1
    return summary


def persist_question_import_plan(course: Course, plan: QuestionImportPlan) -> dict[str, object]:
    """
    将已通过校验的导入计划写入数据库。

    :param course: 目标课程。
    :param plan: 导入计划。
    :return: 导入结果。
    """
    preview = build_question_import_preview(plan)
    if not preview["can_confirm"]:
        raise ValueError("导入文件存在校验错误，不能确认入库")

    context = build_question_import_context(course)
    created_count = 0
    linked_count = 0
    skipped_duplicates = 0
    unmatched_names: set[str] = set()
    with transaction.atomic():
        existing_contents = set(
            Question.objects.filter(course=course).values_list("content", flat=True)
        )
        for row in plan.rows:
            payload = row.payload
            if payload is None:
                continue
            if payload.content in existing_contents:
                skipped_duplicates += 1
                continue
            question = create_question_from_payload(course, payload)
            linked = link_question_knowledge_points(
                question,
                payload.knowledge_point_names,
                context,
                unmatched_names,
            )
            created_count += 1
            linked_count += 1 if linked else 0
            existing_contents.add(payload.content)

    return {
        "created_count": created_count,
        "linked_count": linked_count,
        "unlinked_count": max(created_count - linked_count, 0),
        "skipped_duplicates": skipped_duplicates,
        "unmatched_knowledge_points": sorted(unmatched_names),
        "preview": preview,
        "confirm_required": False,
    }


def annotate_question_quality(questions: QuerySet[Question]) -> QuerySet[Question]:
    """
    为题目列表补充组卷与答题质量统计。

    :param questions: 题目查询集。
    :return: 带注解查询集。
    """
    from django.db.models import Count, Q

    return questions.annotate(
        exam_count=Count("examquestion", distinct=True),
        attempt_count=Count("answer_histories", distinct=True),
        correct_attempt_count=Count(
            "answer_histories",
            filter=Q(answer_histories__is_correct=True),
            distinct=True,
        ),
    )


__all__ = [
    "annotate_question_quality",
    "build_question_import_plan",
    "build_question_import_response",
    "normalize_bool_flag",
    "persist_question_import_plan",
]
