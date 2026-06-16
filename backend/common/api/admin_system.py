#!/user/bin/env python
# -*- coding: UTF-8 -*-
'''
管理端系统健康接口。
@Project : adaptive-edu
@File : admin_system.py
@Author : Qintsg
@Date : 2026-06-16 00:00
'''

from __future__ import annotations

from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response

from common.http.permissions import IsAdmin
from common.http.responses import success_response
from tools.diagnostics import collect_system_health


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsAdmin])
def admin_system_health(_request: Request) -> Response:
    """
    获取系统健康聚合状态。

    :param _request: DRF 请求。
    :return: PostgreSQL、Neo4j、RAG、KT、LLM 等状态。
    """
    return success_response(data=collect_system_health())
