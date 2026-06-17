"""
教师端知识管理共享工具。

集中放置分页、CSV 响应、知识点关联和 RAG 索引刷新等跨端点复用逻辑。
"""
from __future__ import annotations

import codecs
import logging
from collections.abc import Iterable
from typing import Protocol, cast

from django.http import HttpResponse
from rest_framework.request import Request
from rest_framework.response import Response

from assessments.models import Question
from common.http.responses import error_response
from common.neo4j.service import GraphRAGUnavailableError, Neo4jUnavailableError, neo4j_service
from knowledge.api.neo4j_errors import neo4j_unavailable_response

from knowledge.models import KnowledgePoint, Resource


logger = logging.getLogger(__name__)
UTF8_BOM = codecs.BOM_UTF8.decode("utf-8")
KnowledgePointReference = int | str | KnowledgePoint


class KnowledgePointRelationSetter(Protocol):
    """支持 set 的知识点关系管理器协议。"""

    def set(self, points: Iterable[KnowledgePointReference]) -> None:
        """替换知识点关联。"""


class KnowledgePointRelationAdder(Protocol):
    """支持 add 的知识点关系管理器协议。"""

    def add(self, *points: KnowledgePoint) -> None:
        """追加知识点关联。"""


def bad_request(msg: str) -> Response:
    """返回 400 错误响应。"""
    return error_response(msg=msg)


def require_course_edit_permission(request: Request, course_id: int) -> Response | None:
    """校验当前用户是否可编辑课程。

    :param request: DRF 请求。
    :param course_id: 课程 ID。
    :return: 无权限或课程不存在时返回错误响应，否则返回 None。
    """
    from courses.models import Course

    try:
        course = Course.objects.get(id=course_id)
    except Course.DoesNotExist:
        return error_response(msg="课程不存在", code=404)
    if not course.can_edit(request.user):
        return error_response(msg="权限不足", code=403)
    return None


def parse_pagination(
    request: Request,
    *,
    size_keys: tuple[str, ...] = ("page_size", "size"),
    default_size: int = 20,
    max_size: int = 100,
) -> tuple[int, int]:
    """解析分页参数。"""
    try:
        page = max(1, int(request.query_params.get("page", 1)))
        size = default_size
        for size_key in size_keys:
            size_value = request.query_params.get(size_key)
            if size_value not in (None, ""):
                size = int(size_value)
                break
        size = min(max(1, size), max_size)
    except (ValueError, TypeError):
        page = 1
        size = default_size
    return page, size


def replace_knowledge_points(
    relation_manager: KnowledgePointRelationSetter,
    point_values: Iterable[KnowledgePointReference],
) -> None:
    """统一替换多对多知识点关联。"""
    relation_manager.set(point_values)


def require_point_ids(request: Request) -> tuple[list[int | str], Response | None]:
    """从请求中提取必填知识点 ID 列表。"""
    raw_point_ids = request.data.get("knowledge_point_ids", [])
    if isinstance(raw_point_ids, list):
        point_ids = raw_point_ids
    elif raw_point_ids in (None, ""):
        point_ids = []
    else:
        point_ids = [raw_point_ids]

    if not point_ids:
        return [], bad_request("请提供知识点ID列表")
    return point_ids, None


def link_knowledge_points(target: Resource | Question, point_ids: list[int | str]) -> int:
    """为资源或题目补充知识点关联并刷新 RAG 索引。"""
    points = list(KnowledgePoint.objects.filter(id__in=point_ids, course_id=target.course_id))
    cast(KnowledgePointRelationAdder, target.knowledge_points).add(*points)
    refresh_course_rag_index(target.course_id)
    return len(points)


def extract_question_answer_text(question: Question) -> str:
    """提取题目的导出答案文本。"""
    answer_payload = question.answer if isinstance(question.answer, dict) else {}
    answer_value = answer_payload.get("answer")
    if answer_value not in (None, ""):
        return str(answer_value)
    answers = answer_payload.get("answers")
    if isinstance(answers, list):
        return ",".join(str(answer) for answer in answers if answer is not None)
    return ""


def build_csv_download_response(filename: str) -> HttpResponse:
    """构造带 BOM 的 CSV 下载响应。"""
    response = HttpResponse(content_type="text/csv; charset=utf-8-sig")
    response["Content-Disposition"] = f'attachment; filename="{filename}"'
    response.write(UTF8_BOM)
    return response


def refresh_course_rag_index(course_id: int) -> None:
    """在知识图谱、题库、资源变更后刷新课程级 RAG 索引。"""
    try:
        from tools.rag_index import refresh_rag_corpus

        refresh_rag_corpus(course_id=course_id)
        logger.info("课程 RAG 索引刷新成功: course=%s", course_id)
    except Neo4jUnavailableError as error:
        logger.error("课程 RAG 索引刷新失败，Neo4j 不可用: course=%s error=%s", course_id, error)
        raise
    except Exception as error:
        logger.error("课程 RAG 索引刷新失败: course=%s error=%s", course_id, error)
        raise GraphRAGUnavailableError(f"课程 GraphRAG 索引刷新失败: {error}") from error


def refresh_course_rag_index_or_error(course_id: int) -> Response | None:
    """严格刷新图谱相关 RAG 索引，Neo4j 故障时返回统一错误响应。"""
    try:
        refresh_course_rag_index(course_id)
    except Neo4jUnavailableError as error:
        return neo4j_unavailable_response(error)
    return None


def clear_course_rag_runtime_artifacts(course_id: int) -> None:
    """清理课程 GraphRAG 外部物化产物，避免失败事务留下半成品证据。"""
    try:
        neo4j_service.sync_course_graphrag_projection(
            course_id=course_id,
            documents=[],
            about_links=[],
        )
        logger.info("课程 GraphRAG Neo4j 投影补偿清理完成: course=%s", course_id)
    except Exception as error:  # noqa: BLE001
        logger.error("课程 GraphRAG Neo4j 投影补偿清理失败: course=%s error=%s", course_id, error)

    try:
        from platform_ai.rag.runtime import student_graphrag_runtime

        student_graphrag_runtime.clear_course_payload(course_id)
        logger.info("课程 GraphRAG Qdrant 集合补偿清理完成: course=%s", course_id)
    except Exception as error:  # noqa: BLE001
        logger.error("课程 GraphRAG Qdrant 集合补偿清理失败: course=%s error=%s", course_id, error)


def compensate_course_graph_after_rollback(course_id: int, reason: Exception | str) -> None:
    """在数据库事务回滚后，用当前事务库真相补偿外部 Neo4j 状态。

    :param course_id: 需要补偿的课程 ID。
    :param reason: 触发补偿的原始异常或说明。
    :return: None。
    """
    try:
        neo4j_service.sync_knowledge_graph(course_id)
        logger.info("课程 Neo4j 图谱补偿同步完成: course=%s reason=%s", course_id, reason)
    except Exception as error:  # noqa: BLE001
        logger.error("课程 Neo4j 图谱补偿同步失败: course=%s reason=%s error=%s", course_id, reason, error)

    clear_course_rag_runtime_artifacts(course_id)


def graph_write_failure_response(
    course_ids: int | Iterable[int],
    error: Neo4jUnavailableError,
) -> Response:
    """处理图谱相关写失败：先补偿外部状态，再返回统一 503。

    :param course_ids: 受影响课程 ID 或课程 ID 集合。
    :param error: 原始强依赖异常。
    :return: 统一 Neo4j 不可用响应。
    """
    if isinstance(course_ids, int):
        normalized_course_ids = [course_ids]
    else:
        normalized_course_ids = [int(course_id) for course_id in course_ids if course_id]

    for course_id in sorted(set(normalized_course_ids)):
        compensate_course_graph_after_rollback(course_id, error)
    return neo4j_unavailable_response(error)
