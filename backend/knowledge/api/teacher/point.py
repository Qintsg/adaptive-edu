"""教师端知识点管理视图。"""
from __future__ import annotations

import logging

from django.db import transaction
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response

from common.neo4j.service import Neo4jUnavailableError, neo4j_service
from common.http.permissions import IsTeacherOrAdmin
from common.http.responses import error_response, success_response
from common.domain.utils import resolve_course_id as _resolve_course_id

from knowledge.models import KnowledgePoint, KnowledgeRelation
from knowledge.api.teacher.helpers import (
    bad_request,
    graph_write_failure_response,
    refresh_course_rag_index,
    require_course_edit_permission,
)
from knowledge.api.map_support import build_point_impact_summary
from knowledge.api.neo4j_errors import neo4j_unavailable_response
from knowledge.services.graph_cache import invalidate_course_knowledge_map_cache


logger = logging.getLogger(__name__)


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsTeacherOrAdmin])
def knowledge_point_list(request: Request) -> Response:
    """获取知识点列表，Neo4j 不可用时直接报错。"""
    course_id, err = _resolve_course_id(request)
    if err:
        return err

    try:
        neo4j_points = neo4j_service.get_knowledge_points_neo4j(course_id)
    except Neo4jUnavailableError as error:
        logger.error("[knowledge_point_list] Neo4j不可用: course=%s error=%s", course_id, error)
        return neo4j_unavailable_response(error)
    return success_response(data={
        "points": [{
            "point_id": point.get("id"),
            "point_name": point.get("name", ""),
            "description": point.get("description", ""),
            "chapter": point.get("chapter", ""),
            "order": point.get("order_index", 0),
            "is_published": point.get("is_published", True),
        } for point in neo4j_points],
        "data_source": "neo4j",
    })


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsTeacherOrAdmin])
def knowledge_point_create(request: Request) -> Response:
    """创建知识点。"""
    course_id, err = _resolve_course_id(request)
    if err:
        return err
    permission_error = require_course_edit_permission(request, course_id)
    if permission_error:
        return permission_error
    point_name = request.data.get("point_name")
    description = request.data.get("description", "")
    prerequisites = request.data.get("prerequisites", [])
    chapter = request.data.get("chapter", "")

    if not point_name:
        return bad_request("缺少必要参数")
    if isinstance(prerequisites, str):
        prerequisites = [point_id.strip() for point_id in prerequisites.split(",") if point_id.strip()]

    try:
        neo4j_service.ensure_available()
    except Neo4jUnavailableError as error:
        return neo4j_unavailable_response(error)

    max_order = KnowledgePoint.objects.filter(course_id=course_id).count()
    graph_write_attempted = False
    try:
        with transaction.atomic():
            point = KnowledgePoint.objects.create(
                course_id=course_id,
                name=point_name,
                description=description,
                chapter=chapter,
                order=max_order,
            )
            for pre_id in prerequisites:
                try:
                    pre_id_int = int(pre_id)
                except (TypeError, ValueError):
                    continue
                try:
                    pre_point = KnowledgePoint.objects.get(id=pre_id_int, course_id=course_id)
                    KnowledgeRelation.objects.create(
                        course_id=course_id,
                        pre_point=pre_point,
                        post_point=point,
                        relation_type="prerequisite",
                    )
                except KnowledgePoint.DoesNotExist:
                    continue
            graph_write_attempted = True
            neo4j_service.sync_single_point(point)
            for relation in KnowledgeRelation.objects.filter(post_point=point):
                neo4j_service.sync_single_relation(relation)
            invalidate_course_knowledge_map_cache(course_id)
            refresh_course_rag_index(course_id)
    except Neo4jUnavailableError as error:
        logger.error("[knowledge_point_create] Neo4j同步失败: course=%s error=%s", course_id, error)
        if graph_write_attempted:
            return graph_write_failure_response(course_id, error)
        return neo4j_unavailable_response(error)

    return success_response(
        data={"point_id": getattr(point, "id", None) or getattr(point, "pk", None), "point_name": point.name},
        msg="知识点创建成功",
    )


@api_view(["GET", "PUT"])
@permission_classes([IsAuthenticated, IsTeacherOrAdmin])
def knowledge_point_update(request: Request, point_id: int) -> Response:
    """获取或更新知识点。"""
    try:
        point = KnowledgePoint.objects.select_related("course").get(id=point_id)
    except KnowledgePoint.DoesNotExist:
        return error_response(msg="知识点不存在", code=404)
    if not point.course.can_edit(request.user):
        return error_response(msg="权限不足", code=403)

    if request.method == "GET":
        return success_response(data={
            "point_id": point.id,
            "point_name": point.name,
            "description": point.description or "",
            "chapter": point.chapter or "",
            "order": point.order,
            "is_published": point.is_published,
            "course_id": point.course_id,
            "impact_summary": build_point_impact_summary(point),
        })

    try:
        neo4j_service.ensure_available()
    except Neo4jUnavailableError as error:
        return neo4j_unavailable_response(error)

    graph_write_attempted = False
    try:
        with transaction.atomic():
            if "point_name" in request.data:
                point.name = request.data["point_name"]
            if "name" in request.data:
                point.name = request.data["name"]
            if "description" in request.data:
                point.description = request.data["description"]
            if "chapter" in request.data:
                point.chapter = request.data["chapter"]
            if "order" in request.data:
                point.order = request.data["order"]
            if "is_published" in request.data:
                point.is_published = request.data["is_published"]

            point.save()
            graph_write_attempted = True
            neo4j_service.sync_single_point(point)
            invalidate_course_knowledge_map_cache(point.course_id)
            refresh_course_rag_index(point.course_id)
    except Neo4jUnavailableError as error:
        logger.error("[knowledge_point_update] Neo4j同步失败: point=%s error=%s", point_id, error)
        if graph_write_attempted:
            return graph_write_failure_response(point.course_id, error)
        return neo4j_unavailable_response(error)
    return success_response(
        data={"point_id": getattr(point, "id", None) or getattr(point, "pk", None), "point_name": point.name},
        msg="知识点更新成功",
    )


@api_view(["DELETE"])
@permission_classes([IsAuthenticated, IsTeacherOrAdmin])
def knowledge_point_delete(request: Request, point_id: int) -> Response:
    """删除知识点。"""
    try:
        point = KnowledgePoint.objects.select_related("course").get(id=point_id)
    except KnowledgePoint.DoesNotExist:
        return error_response(msg="知识点不存在", code=404)
    if not point.course.can_edit(request.user):
        return error_response(msg="权限不足", code=403)

    try:
        neo4j_service.ensure_available()
    except Neo4jUnavailableError as error:
        return neo4j_unavailable_response(error)

    course_id = point.course_id
    graph_write_attempted = False
    try:
        with transaction.atomic():
            graph_write_attempted = True
            neo4j_service.delete_point_neo4j(point_id)
            KnowledgeRelation.objects.filter(pre_point=point).delete()
            KnowledgeRelation.objects.filter(post_point=point).delete()
            point.delete()
            invalidate_course_knowledge_map_cache(course_id)
            refresh_course_rag_index(course_id)
    except Neo4jUnavailableError as error:
        logger.error("[knowledge_point_delete] Neo4j同步失败: point=%s error=%s", point_id, error)
        if graph_write_attempted:
            return graph_write_failure_response(course_id, error)
        return neo4j_unavailable_response(error)
    return success_response(msg="知识点删除成功")
