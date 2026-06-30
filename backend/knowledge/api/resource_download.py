#!/user/bin/env python
# -*- coding: UTF-8 -*-
'''
受保护的课程资源文件下载接口。
@Project : adaptive-edu
@File : resource_download.py
@Author : Qintsg
@Date : 2026-06-30 00:00
'''

from __future__ import annotations

import mimetypes
from pathlib import Path

from django.http import FileResponse
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response

from common.http.responses import error_response, forbidden_response
from knowledge.models import Resource
from knowledge.services.resource_files import can_download_resource


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def resource_download(request: Request, resource_id: int) -> FileResponse | Response:
    """
    下载课程资源文件，按课程角色做二次授权。

    :param request: DRF 请求对象。
    :param resource_id: 资源 ID。
    :return: 文件响应或统一错误响应。
    """
    resource = Resource.objects.select_related("course").filter(id=resource_id).first()
    if resource is None or not resource.file:
        return error_response(msg="资源文件不存在", code=404)
    if not can_download_resource(request.user, resource):
        return forbidden_response(msg="无权下载此资源")

    try:
        file_path = Path(resource.file.path)
    except (NotImplementedError, ValueError):
        return error_response(msg="资源文件不存在", code=404)
    if not file_path.exists() or not file_path.is_file():
        return error_response(msg="资源文件不存在", code=404)

    content_type = mimetypes.guess_type(file_path.name)[0] or "application/octet-stream"
    return FileResponse(
        open(file_path, "rb"),
        as_attachment=True,
        filename=file_path.name,
        content_type=content_type,
    )
