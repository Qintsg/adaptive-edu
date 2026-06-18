"""教师端知识关系管理视图。"""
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
from knowledge.api.neo4j_errors import neo4j_unavailable_response
from knowledge.api.teacher.helpers import (
    bad_request,
    graph_write_failure_response,
    refresh_course_rag_index,
    require_course_edit_permission,
)
from knowledge.api.teacher.map_support import normalize_relation_type
from knowledge.services.graph_cache import invalidate_course_knowledge_map_cache


logger = logging.getLogger(__name__)

ALLOWED_RELATION_TYPES = {choice[0] for choice in KnowledgeRelation.RELATION_TYPES}


def _would_create_prerequisite_cycle(
    *,
    course_id: int,
    pre_point_id: int,
    post_point_id: int,
    ignored_relation_id: int | None = None,
) -> bool:
    """判断新增先修边是否会形成环。

    :param course_id: 课程 ID。
    :param pre_point_id: 前序知识点 ID。
    :param post_point_id: 后续知识点 ID。
    :return: 若会形成环则返回 True。
    """
    adjacency: dict[int, set[int]] = {}
    prerequisite_relations = KnowledgeRelation.objects.filter(
        course_id=course_id,
        relation_type="prerequisite",
    ).values_list("pre_point_id", "post_point_id")
    if ignored_relation_id is not None:
        prerequisite_relations = prerequisite_relations.exclude(id=ignored_relation_id)
    for source_id, target_id in prerequisite_relations:
        adjacency.setdefault(source_id, set()).add(target_id)

    target_stack = [post_point_id]
    visited: set[int] = set()
    while target_stack:
        current_id = target_stack.pop()
        if current_id == pre_point_id:
            return True
        if current_id in visited:
            continue
        visited.add(current_id)
        target_stack.extend(adjacency.get(current_id, set()))
    return False


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsTeacherOrAdmin])
def knowledge_relation_list(request: Request) -> Response:
    """获取知识点关系列表，Neo4j 不可用时直接报错。"""
    course_id, err = _resolve_course_id(request)
    if err:
        return err

    try:
        neo4j_relations = neo4j_service.get_knowledge_relations_neo4j(course_id)
    except Neo4jUnavailableError as error:
        logger.error("[knowledge_relation_list] Neo4j不可用: course=%s error=%s", course_id, error)
        return neo4j_unavailable_response(error)
    return success_response(data={
        "relations": [{
            "relation_id": relation.get("relation_id"),
            "from_point_id": relation.get("pre_point_id"),
            "from_point_name": relation.get("pre_point_name", ""),
            "to_point_id": relation.get("post_point_id"),
            "to_point_name": relation.get("post_point_name", ""),
            "relation_type": relation.get("relation_type", "prerequisite"),
        } for relation in neo4j_relations],
        "count": len(neo4j_relations),
        "data_source": "neo4j",
    })


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsTeacherOrAdmin])
def knowledge_relation_create(request: Request) -> Response:
    """创建知识点关系。"""
    course_id, err = _resolve_course_id(request)
    if err:
        return err
    permission_error = require_course_edit_permission(request, course_id)
    if permission_error:
        return permission_error

    from_point_id = request.data.get("from_point_id")
    to_point_id = request.data.get("to_point_id")
    relation_type = normalize_relation_type(request.data.get("relation_type", "prerequisite"))
    if not from_point_id or not to_point_id:
        return bad_request("缺少 from_point_id 或 to_point_id")
    if str(from_point_id) == str(to_point_id):
        return bad_request("不能创建自引用关系")
    if relation_type not in ALLOWED_RELATION_TYPES:
        return bad_request("不支持的关系类型")

    try:
        pre_point = KnowledgePoint.objects.get(pk=from_point_id, course_id=course_id)
        post_point = KnowledgePoint.objects.get(pk=to_point_id, course_id=course_id)
    except KnowledgePoint.DoesNotExist:
        return error_response(msg="知识点不存在", code=404)

    if relation_type == "prerequisite" and _would_create_prerequisite_cycle(
        course_id=course_id,
        pre_point_id=pre_point.id,
        post_point_id=post_point.id,
    ):
        return bad_request("先修关系不能形成环路")

    try:
        neo4j_service.ensure_available()
    except Neo4jUnavailableError as error:
        return neo4j_unavailable_response(error)

    graph_write_attempted = False
    try:
        with transaction.atomic():
            relation, created = KnowledgeRelation.objects.get_or_create(
                course_id=course_id,
                pre_point=pre_point,
                post_point=post_point,
                defaults={"relation_type": relation_type},
            )
            updated = False
            if not created and relation.relation_type != relation_type:
                relation.relation_type = relation_type
                relation.save(update_fields=["relation_type"])
                updated = True
            if created or updated:
                graph_write_attempted = True
                neo4j_service.sync_knowledge_graph(course_id)
                invalidate_course_knowledge_map_cache(course_id)
                refresh_course_rag_index(course_id)
    except Neo4jUnavailableError as error:
        logger.error("[knowledge_relation_create] Neo4j同步失败: course=%s error=%s", course_id, error)
        if graph_write_attempted:
            return graph_write_failure_response(course_id, error)
        return neo4j_unavailable_response(error)

    return success_response(
        data={
            "relation_id": getattr(relation, "id", None) or getattr(relation, "pk", None),
            "created": created,
            "updated": updated,
        },
        msg="关系创建成功" if created else "关系已更新" if updated else "关系已存在",
    )


@api_view(["DELETE", "PUT"])
@permission_classes([IsAuthenticated, IsTeacherOrAdmin])
def knowledge_relation_delete(request: Request, relation_id: int) -> Response:
    """删除或更新知识点关系。"""
    try:
        relation = KnowledgeRelation.objects.select_related("course", "pre_point", "post_point").get(pk=relation_id)
    except KnowledgeRelation.DoesNotExist:
        return error_response(msg="关系不存在", code=404)
    if not relation.course.can_edit(request.user):
        return error_response(msg="权限不足", code=403)

    if request.method == "PUT":
        return _update_knowledge_relation(request, relation)

    course_id = relation.course_id
    try:
        neo4j_service.ensure_available()
    except Neo4jUnavailableError as error:
        return neo4j_unavailable_response(error)

    graph_write_attempted = False
    try:
        with transaction.atomic():
            graph_write_attempted = True
            neo4j_service.delete_relation_neo4j(relation.pre_point_id, relation.post_point_id)
            relation.delete()
            invalidate_course_knowledge_map_cache(course_id)
            refresh_course_rag_index(course_id)
    except Neo4jUnavailableError as error:
        logger.error("[knowledge_relation_delete] Neo4j同步失败: relation=%s error=%s", relation_id, error)
        if graph_write_attempted:
            return graph_write_failure_response(course_id, error)
        return neo4j_unavailable_response(error)
    return success_response(msg="关系删除成功")


def _update_knowledge_relation(request: Request, relation: KnowledgeRelation) -> Response:
    """更新知识点关系端点和类型。"""
    course_id = relation.course_id
    from_point_id = request.data.get("from_point_id", relation.pre_point_id)
    to_point_id = request.data.get("to_point_id", relation.post_point_id)
    relation_type = normalize_relation_type(request.data.get("relation_type", relation.relation_type))

    if str(from_point_id) == str(to_point_id):
        return bad_request("不能创建自引用关系")
    if relation_type not in ALLOWED_RELATION_TYPES:
        return bad_request("不支持的关系类型")

    try:
        pre_point = KnowledgePoint.objects.get(pk=from_point_id, course_id=course_id)
        post_point = KnowledgePoint.objects.get(pk=to_point_id, course_id=course_id)
    except KnowledgePoint.DoesNotExist:
        return error_response(msg="知识点不存在", code=404)

    if relation_type == "prerequisite" and _would_create_prerequisite_cycle(
        course_id=course_id,
        pre_point_id=pre_point.id,
        post_point_id=post_point.id,
        ignored_relation_id=relation.id,
    ):
        return bad_request("先修关系不能形成环路")

    duplicate_relation = KnowledgeRelation.objects.filter(
        course_id=course_id,
        pre_point=pre_point,
        post_point=post_point,
    ).exclude(pk=relation.pk).first()
    if duplicate_relation is not None:
        return bad_request("关系已存在")

    try:
        neo4j_service.ensure_available()
    except Neo4jUnavailableError as error:
        return neo4j_unavailable_response(error)

    graph_write_attempted = False
    try:
        with transaction.atomic():
            relation.pre_point = pre_point
            relation.post_point = post_point
            relation.relation_type = relation_type
            relation.save(update_fields=["pre_point", "post_point", "relation_type"])
            graph_write_attempted = True
            neo4j_service.sync_knowledge_graph(course_id)
            invalidate_course_knowledge_map_cache(course_id)
            refresh_course_rag_index(course_id)
    except Neo4jUnavailableError as error:
        logger.error("[knowledge_relation_update] Neo4j同步失败: relation=%s error=%s", relation.id, error)
        if graph_write_attempted:
            return graph_write_failure_response(course_id, error)
        return neo4j_unavailable_response(error)
    return success_response(
        data={
            "relation_id": getattr(relation, "id", None) or getattr(relation, "pk", None),
            "updated": True,
        },
        msg="关系已更新",
    )
