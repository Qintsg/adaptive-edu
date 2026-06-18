from __future__ import annotations

import re
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from tools.testing import (
    CheckResult,
    _extract_data,
    _login,
    _print_checks,
    _request,
    _resolve_course_id,
)

DEFAULT_BASE_URL = "http://127.0.0.1:8000"
TEMP_PREFIX = "[API回归]"


def record_check(
    checks: List[CheckResult],
    name: str,
    resp,
    err: Optional[str],
    expected: Tuple[int, ...] = (200,),
    detail: Optional[str] = None,
) -> Tuple[Optional[Any], bool]:
    """记录普通 JSON 接口检查结果。"""
    if err:
        checks.append(CheckResult(name, False, err))
        return None, False
    if resp is None:
        checks.append(CheckResult(name, False, "无响应对象"))
        return None, False

    ok = resp.status_code in expected
    payload = _extract_data(resp)
    success_detail = detail or ("ok" if ok else f"unexpected={resp.status_code}")
    checks.append(CheckResult(name, ok, success_detail, status_code=resp.status_code))
    return payload, ok


def record_blob_check(
    checks: List[CheckResult],
    name: str,
    resp,
    err: Optional[str],
    expected: Tuple[int, ...] = (200,),
) -> bool:
    """记录二进制导出接口检查结果。"""
    if err:
        checks.append(CheckResult(name, False, err))
        return False
    if resp is None:
        checks.append(CheckResult(name, False, "无响应对象"))
        return False

    ok = resp.status_code in expected and bool(resp.content)
    detail = f"bytes={len(resp.content)}" if ok else "导出失败"
    checks.append(CheckResult(name, ok, detail, status_code=resp.status_code))
    return ok


def first_option_value(option: object) -> Any:
    """提取题目选项中可提交的答案值。"""
    if isinstance(option, dict):
        return option.get("answer_value") or option.get("value") or option.get("key")
    return option


def build_choice_answer(options: list[object], *, multiple: bool) -> Any:
    """构造单选或多选题的默认答案。"""
    first_value = first_option_value(options[0]) if options else None
    if multiple:
        return [first_value] if first_value is not None else []
    return first_value or ""


def build_question_answer(question: Dict[str, Any]) -> Any:
    """根据单题题型构造默认提交答案。"""
    question_type = question.get("type") or question.get("question_type")
    options = question.get("options") or []
    if question_type == "multiple_choice":
        return build_choice_answer(options, multiple=True)
    if question_type == "true_false":
        return "true"
    if question_type in {"single_choice", "single"}:
        return build_choice_answer(options, multiple=False)
    return "测试答案"


def build_exam_answers(questions: List[Dict[str, Any]]) -> Dict[str, Any]:
    """根据试卷题型构造默认答题载荷。"""
    answers: Dict[str, Any] = {}
    for question in questions:
        question_id = str(question.get("question_id") or question.get("id"))
        answers[question_id] = build_question_answer(question)
    return answers


def load_documented_paths() -> List[str]:
    """读取 OpenAPI 文档中声明的路径列表。"""
    api_doc = Path(__file__).resolve().parents[2] / "docs" / "api.yaml"
    if not api_doc.exists():
        return []
    try:
        text = api_doc.read_text(encoding="utf-8")
    except (OSError, UnicodeDecodeError):
        return []

    return [line.strip().rstrip(":") for line in text.splitlines() if re.match(r"^  /", line)]


def build_auth_headers(token: Optional[str]) -> Dict[str, str]:
    """将登录 token 转换为 Bearer 认证头。"""
    return {"Authorization": f"Bearer {token}"} if token else {}


def pick_first_id(
    payload: Optional[Dict[str, Any]], list_key: str, *candidate_keys: str
) -> Optional[Any]:
    """从列表型接口返回中提取首个对象主键。"""
    if not isinstance(payload, dict):
        return None
    items = payload.get(list_key) or []
    if not items:
        return None
    first_item = items[0]
    if not isinstance(first_item, dict):
        return None

    for key in candidate_keys:
        value = first_item.get(key)
        if value is not None:
            return value
    return None


def _parse_iso(value: str) -> datetime:
    """将ISO格式时间字符串解析为带时区的datetime。"""
    dt = datetime.fromisoformat(value)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt


def pick_submittable_exam(
    payload: Optional[Dict[str, Any]], list_key: str, id_key: str
) -> Optional[Any]:
    """选取未提交且在时间窗口内的考试ID。

    :param payload: 考试列表接口返回体。
    :param list_key: 列表字段名。
    :param id_key: 考试ID字段名。
    :return: 符合条件的考试ID，无匹配时返回None。
    """
    if not isinstance(payload, dict):
        return None
    items = payload.get(list_key) or []
    now = datetime.now(timezone.utc)
    for item in items:
        if not isinstance(item, dict):
            continue
        if item.get("submitted"):
            continue
        start = item.get("start_time")
        end = item.get("end_time")
        if start and _parse_iso(start) > now:
            continue
        if end and _parse_iso(end) < now:
            continue
        exam_id = item.get(id_key)
        if exam_id is not None:
            return exam_id
    return None


def _parse_iso(value: str) -> datetime:
    """将 ISO8601 字符串解析为带时区的 datetime。"""
    dt = datetime.fromisoformat(value)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt


def pick_submittable_exam(
    payload: Optional[Dict[str, Any]], list_key: str, id_key: str
) -> Optional[Any]:
    """选取未提交且在时间窗口内的考试 ID。

    遍历考试列表，优先返回 ``submitted=False`` 且当前时间在
    ``start_time`` / ``end_time`` 窗口内的考试。若全部不符合则返回 None，
    调用方应回退到 ``pick_first_id`` 并将 403 纳入预期状态码。

    :param payload: 考试列表接口返回体。
    :param list_key: 列表字段名。
    :param id_key: 考试主键字段名。
    :return: 可用的考试 ID 或 None。
    """
    if not isinstance(payload, dict):
        return None
    items = payload.get(list_key) or []
    now = datetime.now(timezone.utc)
    for item in items:
        if not isinstance(item, dict):
            continue
        if item.get("submitted"):
            continue
        start_raw = item.get("start_time")
        end_raw = item.get("end_time")
        if start_raw and _parse_iso(start_raw) > now:
            continue
        if end_raw and _parse_iso(end_raw) < now:
            continue
        exam_id = item.get(id_key)
        if exam_id is not None:
            return exam_id
    return None


def pick_submittable_exam(
    payload: Optional[Dict[str, Any]], list_key: str, id_key: str
) -> Optional[Any]:
    """从考试列表中选取未提交且在时间窗口内的考试ID。

    :param payload: 考试列表接口返回数据。
    :param list_key: 列表字段名。
    :param id_key: 考试ID字段名。
    :return: 符合条件的考试ID，若无则返回 None。
    """
    if not isinstance(payload, dict):
        return None
    items = payload.get(list_key) or []
    now = datetime.now(timezone.utc)
    for item in items:
        if not isinstance(item, dict):
            continue
        if item.get("submitted"):
            continue
        start_raw = item.get("start_time")
        end_raw = item.get("end_time")
        if start_raw:
            try:
                if datetime.fromisoformat(start_raw) > now:
                    continue
            except (ValueError, TypeError):
                pass
        if end_raw:
            try:
                if datetime.fromisoformat(end_raw) < now:
                    continue
            except (ValueError, TypeError):
                pass
        exam_id = item.get(id_key)
        if exam_id is not None:
            return exam_id
    return None


def pick_submittable_exam(
    payload: Optional[Dict[str, Any]], list_key: str, id_key: str
) -> Optional[Any]:
    """从考试列表中选取未提交且在时间窗口内的考试ID。

    :param payload: 考试列表接口返回的数据体。
    :param list_key: 列表字段名（如 "exams"）。
    :param id_key: 考试ID字段名（如 "exam_id"）。
    :return: 符合条件的考试ID，若无则返回 None。
    """
    if not isinstance(payload, dict):
        return None
    items = payload.get(list_key) or []
    now = datetime.now(timezone.utc)
    for item in items:
        if not isinstance(item, dict):
            continue
        if item.get("submitted"):
            continue
        start_raw = item.get("start_time")
        end_raw = item.get("end_time")
        if start_raw:
            try:
                start_dt = datetime.fromisoformat(start_raw)
                if start_dt > now:
                    continue
            except (ValueError, TypeError):
                pass
        if end_raw:
            try:
                end_dt = datetime.fromisoformat(end_raw)
                if end_dt < now:
                    continue
            except (ValueError, TypeError):
                pass
        exam_id = item.get(id_key)
        if exam_id is not None:
            return exam_id
    return None


def _parse_iso_time(value: Optional[str]) -> Optional[datetime]:
    """安全解析 ISO 时间字符串，失败或空值时返回 None。

    :param value: ISO 格式时间字符串或 None。
    :return: 带时区的 datetime 或 None。
    """
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(value)
    except (ValueError, TypeError):
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed


def pick_submittable_exam(
    payload: Optional[Dict[str, Any]], list_key: str, id_key: str
) -> Optional[Any]:
    """从考试列表中选取未提交且在时间窗口内的考试 ID。

    优先选取 ``submitted`` 为 False 且当前时间在 ``start_time``/``end_time``
    窗口内的考试，避免因考试已提交或不在时间窗口内导致草稿/提交接口返回 403。

    :param payload: 考试列表接口返回的字典。
    :param list_key: 列表字段名（通常为 ``"exams"``）。
    :param id_key: 考试 ID 字段名（通常为 ``"exam_id"``）。
    :return: 符合条件的考试 ID，无匹配时返回 None。
    """
    if not isinstance(payload, dict):
        return None
    items = payload.get(list_key) or []
    now = datetime.now(timezone.utc)
    for item in items:
        if not isinstance(item, dict):
            continue
        if item.get("submitted"):
            continue
        start = _parse_iso_time(item.get("start_time"))
        end = _parse_iso_time(item.get("end_time"))
        if start and start > now:
            continue
        if end and end < now:
            continue
        exam_id = item.get(id_key)
        if exam_id is not None:
            return exam_id
    return None


def run_document_checks(checks: List[CheckResult], base_url: str) -> None:
    """执行健康检查与文档端点检查。"""
    documented_paths = load_documented_paths()
    checks.append(CheckResult("API文档路径统计", True, f"documented_paths={len(documented_paths)}"))

    _, ok = record_check(
        checks,
        "健康检查",
        *_request("GET", f"{base_url}/health/"),
        expected=(200,),
    )
    if not ok:
        return

    for name, path in (
        ("Schema", "/api/schema/"),
        ("Swagger", "/api/docs/"),
        ("ReDoc", "/api/redoc/"),
    ):
        record_check(
            checks,
            f"文档接口-{name}",
            *_request("GET", f"{base_url}{path}"),
            expected=(200,),
        )
