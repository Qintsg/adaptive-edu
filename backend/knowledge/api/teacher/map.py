"""教师端知识图谱导入、保存、发布与导出视图。"""
from __future__ import annotations

import json
import logging

from django.db import transaction
from django.http import HttpResponse
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response

from common.neo4j.service import GraphRAGUnavailableError, Neo4jUnavailableError, neo4j_service
from common.http.permissions import IsTeacherOrAdmin
from common.http.responses import success_response
from common.domain.utils import resolve_course_id as _resolve_course_id

from knowledge.models import KnowledgePoint, KnowledgeRelation
from knowledge.api.teacher.map_support import (
    build_import_confirmation_preview,
    parse_imported_knowledge_map,
    persist_imported_knowledge_map,
    rebuild_graph_relations,
    update_existing_graph_nodes,
    validate_graph_relation_edges,
)
from knowledge.api.neo4j_errors import neo4j_unavailable_response
from knowledge.api.teacher.helpers import (
    bad_request,
    graph_write_failure_response,
    refresh_course_rag_index,
    require_course_edit_permission,
)
from knowledge.services.graph_cache import invalidate_course_knowledge_map_cache


logger = logging.getLogger(__name__)


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsTeacherOrAdmin])
def knowledge_graph_save(request: Request) -> Response:
    """批量保存知识图谱并同步数据库副本。"""
    course_id, err = _resolve_course_id(request)
    if err:
        return err
    permission_error = require_course_edit_permission(request, course_id)
    if permission_error:
        return permission_error

    nodes = request.data.get("nodes", [])
    edges = request.data.get("edges", [])
    if not nodes:
        return bad_request("节点数据为空")
    relation_errors = validate_graph_relation_edges(course_id=course_id, edges=edges)
    if relation_errors:
        first_error = relation_errors[0]
        return bad_request(f"关系校验失败: 第 {first_error.get('row_no')} 行 {first_error.get('message')}")

    graph_write_attempted = False
    try:
        neo4j_service.ensure_available()
        with transaction.atomic():
            update_existing_graph_nodes(course_id=course_id, nodes=nodes)
            rebuild_graph_relations(course_id=course_id, edges=edges)
            graph_write_attempted = True
            neo4j_service.sync_knowledge_graph(course_id)
            invalidate_course_knowledge_map_cache(course_id)
            refresh_course_rag_index(course_id)
        logger.info(f"知识图谱保存后Neo4j同步成功: course={course_id}")
    except Neo4jUnavailableError as exc:
        logger.error(f"知识图谱保存失败，Neo4j不可用: {exc}")
        if graph_write_attempted:
            return graph_write_failure_response(course_id, exc)
        return neo4j_unavailable_response(exc)

    return success_response(msg="知识图谱保存成功")


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsTeacherOrAdmin])
def knowledge_map_import(request: Request) -> Response:
    """导入知识图谱，支持 JSON / Excel。"""
    course_id, err = _resolve_course_id(request)
    if err:
        return err
    permission_error = require_course_edit_permission(request, course_id)
    if permission_error:
        return permission_error
    file = request.FILES.get("file")
    if not file:
        return bad_request("缺少必要参数")

    max_size = 10 * 1024 * 1024
    if file.size > max_size:
        return bad_request("文件大小超过限制(最大10MB)")
    file_ext = file.name.lower().split(".")[-1] if "." in file.name else ""
    if f".{file_ext}" not in [".json", ".csv", ".xlsx", ".xls"]:
        return bad_request("仅支持JSON、CSV或Excel格式文件")

    try:
        nodes, edges, preview = parse_imported_knowledge_map(file)
    except (json.JSONDecodeError, UnicodeDecodeError) as exc:
        return bad_request(f"文件格式错误: {str(exc)}")
    except Exception as exc:
        return bad_request(f"文件读取失败: {str(exc)}")

    if not nodes:
        return bad_request("知识点数据为空")
    if len(nodes) > 1000:
        return bad_request("知识点数量超过限制(最多1000个)")

    confirmation_preview = build_import_confirmation_preview(
        course_id=course_id,
        nodes=nodes,
        edges=edges,
    )
    confirm = str(request.data.get("confirm", "")).lower() in {"1", "true", "yes", "on"}
    if not confirm:
        return success_response(
            data={
                "preview": confirmation_preview,
                "confirm_required": True,
            },
            msg="请先确认导入预览",
        )
    if not confirmation_preview.get("can_confirm", False):
        return bad_request("导入文件存在校验错误，请修正后重试")

    graph_write_attempted = False
    try:
        neo4j_service.ensure_available()
        with transaction.atomic():
            imported_nodes, imported_edges = persist_imported_knowledge_map(
                course_id=course_id,
                nodes=nodes,
                edges=edges,
            )
            graph_write_attempted = True
            neo4j_service.sync_knowledge_graph(course_id)
            invalidate_course_knowledge_map_cache(course_id)
            refresh_course_rag_index(course_id)
        logger.info(f"知识图谱导入后Neo4j同步成功: course={course_id}")
    except Neo4jUnavailableError as exc:
        logger.error(f"知识图谱导入失败，Neo4j不可用: {exc}")
        if graph_write_attempted:
            return graph_write_failure_response(course_id, exc)
        return neo4j_unavailable_response(exc)

    return success_response(
        data={
            "imported_nodes": imported_nodes,
            "imported_edges": imported_edges,
            "preview": confirmation_preview,
            "confirm_required": False,
        },
        msg="知识图谱导入成功",
    )


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsTeacherOrAdmin])
def knowledge_map_publish(request: Request) -> Response:
    """发布课程知识图谱。"""
    course_id, err = _resolve_course_id(request)
    if err:
        return err
    permission_error = require_course_edit_permission(request, course_id)
    if permission_error:
        return permission_error
    confirm = request.data.get("confirm", False)
    if not confirm:
        points = KnowledgePoint.objects.filter(course_id=course_id, is_published=False)
        pending_count = points.count()
        return success_response(data={"pending_count": pending_count, "message": f"有 {pending_count} 个知识点待发布"})

    graph_write_attempted = False
    try:
        neo4j_service.ensure_available()
        with transaction.atomic():
            updated = KnowledgePoint.objects.filter(course_id=course_id).update(is_published=True)
            graph_write_attempted = True
            neo4j_service.sync_knowledge_graph(course_id)
            invalidate_course_knowledge_map_cache(course_id)
            refresh_course_rag_index(course_id)
    except Neo4jUnavailableError as exc:
        logger.error(f"知识图谱发布失败，Neo4j不可用: {exc}")
        if graph_write_attempted:
            return graph_write_failure_response(course_id, exc)
        return neo4j_unavailable_response(exc)

    return success_response(data={"published_count": updated}, msg="知识图谱发布成功")


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsTeacherOrAdmin])
def knowledge_map_build_rag_index(request: Request) -> Response:
    """构建课程 GraphRAG 索引。"""
    course_id, err = _resolve_course_id(request)
    if err:
        return err
    permission_error = require_course_edit_permission(request, course_id)
    if permission_error:
        return permission_error

    from tools.rag_index import refresh_rag_corpus
    try:
        built_paths = refresh_rag_corpus(course_id=course_id)
    except Neo4jUnavailableError as exc:
        logger.error("课程 GraphRAG 索引构建失败，Neo4j不可用: course=%s error=%s", course_id, exc)
        return neo4j_unavailable_response(exc)
    except Exception as exc:
        error = GraphRAGUnavailableError(f"课程 GraphRAG 索引构建失败: {exc}")
        logger.error("课程 GraphRAG 索引构建失败: course=%s error=%s", course_id, exc)
        return neo4j_unavailable_response(error)
    return success_response(data={"course_id": course_id, "index_paths": built_paths}, msg="课程 GraphRAG 索引构建完成")


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsTeacherOrAdmin])
def knowledge_map_export(request: Request) -> HttpResponse | Response:
    """导出知识图谱为 JSON 文件。"""
    course_id, err = _resolve_course_id(request)
    if err:
        return err

    points = KnowledgePoint.objects.filter(course_id=course_id)
    relations = KnowledgeRelation.objects.filter(course_id=course_id)
    payload = {
        "course_id": course_id,
        "knowledge_points": [{
            "id": point.id,
            "name": point.name,
            "description": point.description or "",
            "difficulty": getattr(point, "difficulty", None),
            "parent_id": getattr(point, "parent_id", None),
        } for point in points],
        "relations": [{
            "from_point_id": getattr(relation, "pre_point_id", None),
            "to_point_id": getattr(relation, "post_point_id", None),
            "relation_type": relation.relation_type,
        } for relation in relations],
    }
    response = HttpResponse(json.dumps(payload, ensure_ascii=False, indent=2), content_type="application/json; charset=utf-8")
    response["Content-Disposition"] = f'attachment; filename="knowledge_map_{course_id}.json"'
    return response


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsTeacherOrAdmin])
def knowledge_map_template(request: Request) -> HttpResponse:
    """获取知识图谱导入模板。"""
    template = {
        "knowledge_points": [
            {"name": "示例知识点1", "description": "描述", "difficulty": 3, "parent_id": None},
            {"name": "示例知识点2", "description": "描述", "difficulty": 2, "parent_id": None},
        ],
        "relations": [{
            "from_point_name": "示例知识点1",
            "to_point_name": "示例知识点2",
            "relation_type": "prerequisite",
        }],
    }
    response = HttpResponse(json.dumps(template, ensure_ascii=False, indent=2), content_type="application/json; charset=utf-8")
    response["Content-Disposition"] = 'attachment; filename="knowledge_map_template.json"'
    return response
