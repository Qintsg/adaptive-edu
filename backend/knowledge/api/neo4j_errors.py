"""知识图谱 API 的 Neo4j 错误响应工具。"""

from __future__ import annotations

from rest_framework.response import Response

from common.http.responses import error_response


def neo4j_unavailable_response(error: Exception | str | None = None) -> Response:
    """构建 Neo4j 强依赖失败响应。"""
    detail = str(error or "").strip()
    return error_response(
        msg="Neo4j 数据库不可用，知识图谱服务暂时不可用",
        code=503,
        error_code="NEO4J_UNAVAILABLE",
        errors={"detail": detail} if detail else None,
    )
