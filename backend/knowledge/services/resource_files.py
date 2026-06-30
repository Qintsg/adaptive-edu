#!/user/bin/env python
# -*- coding: UTF-8 -*-
'''
课程资源文件访问控制服务。
@Project : adaptive-edu
@File : resource_files.py
@Author : Qintsg
@Date : 2026-06-30 00:00
'''

from __future__ import annotations

from django.db.models import Q
from django.urls import reverse

from courses.models import Enrollment
from knowledge.models import Resource


def build_resource_download_url(resource: Resource) -> str:
    """
    生成受保护的资源文件下载地址。

    :param resource: 课程资源。
    :return: 资源下载 API 路径。
    """
    return reverse("knowledge:resource_download", kwargs={"resource_id": resource.id})


def can_download_resource(user: object, resource: Resource) -> bool:
    """
    判断用户是否可以下载资源文件。

    :param user: 当前请求用户。
    :param resource: 课程资源。
    :return: 有权限时返回 True。
    """
    if not getattr(user, "is_authenticated", False):
        return False
    if getattr(user, "is_superuser", False) or getattr(user, "role", "") == "admin":
        return True
    if getattr(user, "role", "") == "teacher":
        return bool(resource.course and resource.course.can_edit(user))
    if getattr(user, "role", "") != "student" or not resource.is_visible:
        return False
    return Enrollment.objects.filter(user=user, role="student").filter(
        Q(class_obj__course_id=resource.course_id)
        | Q(class_obj__class_courses__course_id=resource.course_id, class_obj__class_courses__is_active=True)
    ).exists()


def file_url_or_none(resource: Resource) -> str | None:
    """
    将资源文件映射到受保护下载地址。

    :param resource: 课程资源。
    :return: 资源有文件时返回下载 API，否则返回 None。
    """
    return build_resource_download_url(resource) if resource.file else None


__all__ = [
    "build_resource_download_url",
    "can_download_resource",
    "file_url_or_none",
]
