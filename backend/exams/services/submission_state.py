"""考试提交状态判定与查询工具。"""
from __future__ import annotations

from datetime import datetime
from typing import Any

from django.db.models import QuerySet

from exams.models import ExamSubmission


def is_submission_submitted(submission: ExamSubmission | None) -> bool:
    """判断提交记录是否为正式交卷。

    :param submission: 考试提交记录。
    :return: 若记录已正式提交则返回 True。
    """

    return bool(submission and submission.status == ExamSubmission.STATUS_SUBMITTED)


def is_submission_draft(submission: ExamSubmission | None) -> bool:
    """判断提交记录是否为草稿。

    :param submission: 考试提交记录。
    :return: 若记录仍是草稿则返回 True。
    """

    return bool(submission and submission.status == ExamSubmission.STATUS_DRAFT)


def submitted_submissions(queryset: QuerySet | None = None) -> QuerySet:
    """返回只包含正式提交的 QuerySet。

    :param queryset: 待过滤的提交记录查询集，缺省使用全部提交记录。
    :return: 只包含正式提交记录的查询集。
    """

    base_queryset: QuerySet[Any] = queryset if queryset is not None else ExamSubmission.objects.all()
    return base_queryset.filter(status=ExamSubmission.STATUS_SUBMITTED)


def draft_saved_at(submission: ExamSubmission | None) -> datetime | None:
    """读取草稿保存时间，兼容迁移前仅有 submitted_at 的历史草稿。

    :param submission: 考试提交记录。
    :return: 草稿保存时间或 None。
    """

    if not submission:
        return None
    return submission.draft_saved_at or submission.submitted_at
