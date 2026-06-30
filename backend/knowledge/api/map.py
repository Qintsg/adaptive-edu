"""知识图谱、知识点详情与掌握度接口。"""

import logging

from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request

from common.http.permissions import IsStudent
from common.neo4j.service import Neo4jUnavailableError, neo4j_service
from common.http.responses import error_response, success_response
from common.domain.utils import resolve_course_id as _resolve_course_id
from platform_ai.rag import student_learning_rag
from knowledge.api.map_support import (
    build_mastery_lookup,
    build_mastery_payload,
    build_neo4j_knowledge_map_payload,
    build_neo4j_points_payload,
    build_neo4j_relations_payload,
    build_point_detail_payload,
    normalize_relation_records,
)
from knowledge.api.neo4j_errors import neo4j_unavailable_response
from knowledge.models import KnowledgeMastery, KnowledgePoint
from knowledge.services.graph_cache import get_cached_course_knowledge_map


logger = logging.getLogger(__name__)


def _should_include_graph_rag_support(request: Request) -> bool:
    """
    判断知识点详情是否需要构造 GraphRAG 证据摘要。

    :param request: DRF 请求对象。
    :return: 显式开启 GraphRAG 证据时返回 True。
    """
    raw_value = str(request.query_params.get("include_graph_rag", "false")).strip().lower()
    return raw_value in {"1", "true", "yes", "on"}


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsStudent])
def get_knowledge_map(request):
    """获取课程知识图谱数据，Neo4j 不可用时直接报错。"""
    course_id, err = _resolve_course_id(request)
    if err:
        return err

    try:
        neo4j_data = get_cached_course_knowledge_map(
            course_id=course_id,
            published_only=True,
        )
    except Neo4jUnavailableError as error:
        logger.error("[get_knowledge_map] Neo4j不可用: course=%s error=%s", course_id, error)
        return neo4j_unavailable_response(error)

    mastery_lookup = build_mastery_lookup(user=request.user, course_id=course_id)

    return success_response(
        data=build_neo4j_knowledge_map_payload(
            course_id=course_id,
            neo4j_data=neo4j_data,
            mastery_lookup=mastery_lookup,
        )
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsStudent])
def get_knowledge_point_detail(request, point_id):
    """获取知识点详情。"""
    course_id, err = _resolve_course_id(request)
    if err:
        return err

    try:
        point = KnowledgePoint.objects.get(id=point_id, course_id=course_id)
    except KnowledgePoint.DoesNotExist:
        return error_response(msg="知识点不存在", code=404)

    mastery = KnowledgeMastery.objects.filter(
        user=request.user,
        knowledge_point=point,
    ).first()
    mastery_rate = float(mastery.mastery_rate) if mastery else 0
    try:
        neo4j_point = neo4j_service.get_knowledge_point_neo4j(point_id)
    except Neo4jUnavailableError as error:
        logger.error("[get_knowledge_point_detail] Neo4j不可用: point=%s error=%s", point_id, error)
        return neo4j_unavailable_response(error)

    if neo4j_point is None:
        prerequisites = []
        postrequisites = []
    else:
        prerequisites = normalize_relation_records(
            neo4j_point.get("prerequisites", [])
        )
        postrequisites = normalize_relation_records(
            neo4j_point.get("postrequisites", [])
        )
    data_source = "neo4j"

    graph_rag_support = {"summary": "", "sources": [], "mode": "graph_rag_skipped"}
    if _should_include_graph_rag_support(request):
        try:
            graph_rag_support = student_learning_rag.build_point_support_payload(
                course_id=course_id,
                point=point,
            )
        except Neo4jUnavailableError as error:
            logger.error("[get_knowledge_point_detail] GraphRAG Neo4j不可用: point=%s error=%s", point_id, error)
            return neo4j_unavailable_response(error)
        except Exception as error:
            logger.error("知识点详情 GraphRAG 摘要生成失败: point=%s error=%s", point_id, error)
            return neo4j_unavailable_response(error)

    return success_response(
        data=build_point_detail_payload(
            request=request,
            point=point,
            mastery_rate=mastery_rate,
            prerequisites=prerequisites,
            postrequisites=postrequisites,
            data_source=data_source,
            graph_rag_support=graph_rag_support,
        )
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsStudent])
def get_knowledge_relations(request):
    """获取课程知识点关系列表。"""
    course_id, err = _resolve_course_id(request)
    if err:
        return err

    try:
        neo4j_relations = neo4j_service.get_knowledge_relations_neo4j(course_id)
    except Neo4jUnavailableError as error:
        logger.error("[get_knowledge_relations] Neo4j不可用: course=%s error=%s", course_id, error)
        return neo4j_unavailable_response(error)
    return success_response(
        data=build_neo4j_relations_payload(
            course_id=course_id,
            neo4j_relations=neo4j_relations,
        )
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsStudent])
def get_knowledge_points_list(request):
    """获取课程知识点列表。"""
    course_id, err = _resolve_course_id(request)
    if err:
        return err

    chapter = request.query_params.get("chapter")
    point_type = request.query_params.get("type")
    try:
        neo4j_points = neo4j_service.get_knowledge_points_neo4j(course_id)
    except Neo4jUnavailableError as error:
        logger.error("[get_knowledge_points_list] Neo4j不可用: course=%s error=%s", course_id, error)
        return neo4j_unavailable_response(error)

    neo4j_payload = build_neo4j_points_payload(
        course_id=course_id,
        neo4j_points=[
            point for point in neo4j_points
            if (not chapter or point.get("chapter") == chapter)
            and (not point_type or point.get("type") == point_type)
        ],
    )
    if neo4j_payload:
        return success_response(data=neo4j_payload)
    return success_response(
        data={"course_id": course_id, "points": [], "count": 0, "data_source": "neo4j"}
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsStudent])
def get_knowledge_mastery(request):
    """获取用户知识掌握度。"""
    course_id, err = _resolve_course_id(request)
    if err:
        return err

    return success_response(
        data=build_mastery_payload(user=request.user, course_id=course_id)
    )


@api_view(["PUT"])
@permission_classes([IsAuthenticated, IsStudent])
def update_knowledge_mastery(request):
    """手动更新知识点掌握度。"""
    point_id = request.data.get("knowledge_point_id") or request.data.get("point_id")
    mastery_rate = request.data.get("mastery_rate")
    if mastery_rate is None:
        mastery_raw = request.data.get("mastery")
        if mastery_raw is not None:
            try:
                mastery_rate = float(mastery_raw) / 100.0
            except (ValueError, TypeError):
                return error_response(msg="mastery 格式错误")

    if point_id is None or mastery_rate is None:
        return error_response(msg="请提供 knowledge_point_id/point_id 和 mastery_rate/mastery")
    try:
        mastery_rate = float(mastery_rate)
        if not 0 <= mastery_rate <= 1:
            return error_response(msg="掌握度范围为 0~1")
    except (ValueError, TypeError):
        return error_response(msg="mastery_rate 格式错误")

    try:
        point = KnowledgePoint.objects.get(id=point_id)
    except KnowledgePoint.DoesNotExist:
        return error_response(msg="知识点不存在", code=404)

    mastery, created = KnowledgeMastery.objects.update_or_create(
        user=request.user,
        knowledge_point=point,
        defaults={"mastery_rate": mastery_rate, "course_id": point.course_id},
    )
    return success_response(
        data={
            "knowledge_point_id": point.id,
            "mastery_rate": float(mastery.mastery_rate),
            "created": created,
        }
    )
