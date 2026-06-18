#!/user/bin/env python
# -*- coding: UTF-8 -*-
'''
P7-4 高频接口 SQL 查询数审计脚本。
@Project : adaptive-edu
@File : profile_p7_4_queries.py
@Author : Qintsg
@Date : 2026-06-18 00:00
'''

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any


BACKEND_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_ROOT))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "adaptive_edu_api.settings")

import django  # noqa: E402


django.setup()

from django.db import connection  # noqa: E402
from django.test.utils import CaptureQueriesContext  # noqa: E402
from rest_framework.test import APIClient  # noqa: E402

from courses.models import Class, Course  # noqa: E402
from users.models import User  # noqa: E402


@dataclass(frozen=True)
class ProfileTarget:
    """需要审计的 API 目标。"""

    name: str
    method: str
    path: str
    user: User
    query: dict[str, Any] | None = None
    body: dict[str, Any] | None = None


def build_parser() -> argparse.ArgumentParser:
    """
    构造命令行参数解析器。

    :return: 参数解析器。
    """
    parser = argparse.ArgumentParser(
        description="统计 P7-4 五个高频接口及 KT batch 的 SQL 查询数与耗时。",
    )
    parser.add_argument("--student-username", default="", help="学生账号；缺省取第一个 student。")
    parser.add_argument("--teacher-username", default="", help="教师账号；缺省取第一个 teacher。")
    parser.add_argument("--course-id", type=int, default=0, help="课程 ID；缺省取第一个课程。")
    parser.add_argument("--class-id", type=int, default=0, help="班级 ID；缺省取第一个班级。")
    parser.add_argument("--json-output", default="", help="可选 JSON 输出路径。")
    parser.add_argument("--show-sql", action="store_true", help="输出每个目标前 5 条 SQL 摘要。")
    parser.add_argument("--repeat", type=int, default=1, help="同一进程内重复执行次数，用于观察短缓存命中。")
    return parser


def resolve_user(*, role: str, username: str) -> User | None:
    """
    查找审计使用的用户。

    :param role: 用户角色。
    :param username: 指定用户名。
    :return: 用户对象；找不到时返回 None。
    """
    queryset = User.objects.filter(role=role).order_by("id")
    if username:
        queryset = queryset.filter(username=username)
    return queryset.first()


def resolve_course(course_id: int) -> Course | None:
    """
    查找审计课程。

    :param course_id: 可选课程 ID。
    :return: 课程对象；找不到时返回 None。
    """
    queryset = Course.objects.order_by("id")
    if course_id:
        queryset = queryset.filter(id=course_id)
    return queryset.first()


def resolve_class(class_id: int, teacher: User | None) -> Class | None:
    """
    查找审计班级。

    :param class_id: 可选班级 ID。
    :param teacher: 可选教师对象。
    :return: 班级对象；找不到时返回 None。
    """
    queryset = Class.objects.select_related("course", "teacher").order_by("id")
    if class_id:
        queryset = queryset.filter(id=class_id)
    elif teacher is not None:
        queryset = queryset.filter(teacher=teacher)
    return queryset.first()


def build_targets(args: argparse.Namespace) -> tuple[list[ProfileTarget], list[dict[str, str]]]:
    """
    根据当前数据库数据构造审计目标。

    :param args: 命令行参数。
    :return: `(targets, skipped)`。
    """
    skipped: list[dict[str, str]] = []
    student = resolve_user(role="student", username=args.student_username)
    teacher = resolve_user(role="teacher", username=args.teacher_username)
    course = resolve_course(args.course_id)
    class_obj = resolve_class(args.class_id, teacher)

    if student is None:
        skipped.append({"name": "student endpoints", "reason": "缺少 student 用户"})
    if teacher is None:
        skipped.append({"name": "teacher endpoints", "reason": "缺少 teacher 用户"})
    if course is None:
        skipped.append({"name": "course scoped endpoints", "reason": "缺少课程数据"})
    if class_obj is None:
        skipped.append({"name": "teacher class student profiles", "reason": "缺少班级数据"})

    targets: list[ProfileTarget] = []
    if student is not None and course is not None:
        course_query = {"course_id": course.id}
        targets.extend(
            [
                ProfileTarget("图谱结构", "GET", "/api/student/knowledge-map", student, query=course_query),
                ProfileTarget("学生画像", "GET", "/api/student/profile", student, query=course_query),
                ProfileTarget("学习路径详情", "GET", "/api/student/learning-path", student, query=course_query),
            ]
        )
    if teacher is not None and course is not None:
        targets.append(
            ProfileTarget("课程资源列表", "GET", "/api/teacher/resources", teacher, query={"course_id": course.id})
        )
        user_histories = []
        if student is not None:
            user_histories.append(
                {
                    "user_id": student.id,
                    "course_id": course.id,
                    "answer_history": [],
                    "knowledge_points": [],
                }
            )
        targets.append(
            ProfileTarget("KT 批量预测", "POST", "/api/ai/kt/batch-predict", teacher, body={"user_histories": user_histories})
        )
    if teacher is not None and class_obj is not None:
        query = {"course_id": course.id} if course is not None else None
        targets.append(
            ProfileTarget(
                "教师班级学生画像列表",
                "GET",
                f"/api/teacher/classes/{class_obj.id}/student-profiles",
                teacher,
                query=query,
            )
        )
    return targets, skipped


def execute_target(target: ProfileTarget, *, show_sql: bool) -> dict[str, Any]:
    """
    执行单个 API 目标并统计 SQL 查询。

    :param target: API 审计目标。
    :param show_sql: 是否返回 SQL 摘要。
    :return: 审计结果。
    """
    client = APIClient()
    client.force_authenticate(user=target.user)
    started_at = time.perf_counter()
    with CaptureQueriesContext(connection) as query_context:
        if target.method == "GET":
            response = client.get(
                target.path,
                data=target.query or {},
                HTTP_HOST="127.0.0.1",
            )
        else:
            response = client.post(
                target.path,
                data=target.body or {},
                format="json",
                HTTP_HOST="127.0.0.1",
            )
    duration_ms = round((time.perf_counter() - started_at) * 1000, 2)
    result: dict[str, Any] = {
        "name": target.name,
        "method": target.method,
        "path": target.path,
        "status_code": response.status_code,
        "query_count": len(query_context),
        "duration_ms": duration_ms,
    }
    if show_sql:
        result["sql"] = [
            str(query.get("sql", "")).replace("\n", " ")[:240]
            for query in query_context.captured_queries[:5]
        ]
    return result


def print_table(runs: list[dict[str, Any]], skipped: list[dict[str, str]]) -> None:
    """
    输出可读审计表。

    :param runs: 按执行轮次分组的审计结果。
    :param skipped: 跳过项。
    :return: None。
    """
    print("P7-4 高频接口 SQL 查询数审计")
    print("run | name | method | status | queries | duration_ms | path")
    print("---: | --- | --- | --- | ---: | ---: | ---")
    for run_payload in runs:
        run_number = run_payload["run"]
        for item in run_payload["results"]:
            print(
                f"{run_number} | {item['name']} | {item['method']} | {item['status_code']} | "
                f"{item['query_count']} | {item['duration_ms']} | {item['path']}"
            )
            for sql in item.get("sql", []):
                print(f"  SQL: {sql}")
    if skipped:
        print("\nSkipped:")
        for item in skipped:
            print(f"- {item['name']}: {item['reason']}")


def main() -> int:
    """
    CLI 主入口。

    :return: 进程退出码。
    """
    args = build_parser().parse_args()
    targets, skipped = build_targets(args)
    repeat = max(args.repeat, 1)
    runs = [
        {
            "run": run_number,
            "results": [
                execute_target(target, show_sql=args.show_sql)
                for target in targets
            ],
        }
        for run_number in range(1, repeat + 1)
    ]
    payload = {
        "results": runs[-1]["results"] if runs else [],
        "runs": runs,
        "skipped": skipped,
    }
    if args.json_output:
        Path(args.json_output).write_text(
            json.dumps(payload, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
    print_table(runs, skipped)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
