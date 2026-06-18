"""Regression tests for AI-facing student and search services."""

from types import SimpleNamespace
from unittest.mock import Mock, patch
from uuid import UUID

from neo4j_graphrag.types import RetrieverResultItem

from common.neo4j.service import GraphRAGUnavailableError, Neo4jUnavailableError
from platform_ai.rag.runtime.graph_query_support import build_tools_query_context
from platform_ai.rag import student_learning_rag
from platform_ai.rag.runtime import (
    TokenHashEmbedder,
    student_graphrag_runtime,
)

from .fixtures import StudentLearningRAGFixture


class StudentLearningRAGRuntimeTests(StudentLearningRAGFixture):
    @patch("platform_ai.rag.student.index_mixin.neo4j_service.ensure_available")
    @patch("platform_ai.rag.student.index_mixin.load_course_index")
    def test_ensure_index_should_check_neo4j_before_reusing_local_payload(
        self,
        mock_load_course_index,
        mock_ensure_available,
    ):
        """本地 GraphRAG 索引命中时也必须先校验 Neo4j 当前可用。"""
        mock_ensure_available.side_effect = Neo4jUnavailableError("neo4j down")
        mock_load_course_index.return_value = self.payload

        with self.assertRaises(Neo4jUnavailableError):
            student_learning_rag._ensure_index(int(self.course.id))

        mock_load_course_index.assert_not_called()

    @patch("platform_ai.rag.runtime.neo4j_service.sync_course_graphrag_projection")
    @patch.object(student_graphrag_runtime, "_qdrant")
    @patch.object(student_graphrag_runtime, "_embedder")
    def test_runtime_materialization_should_write_qdrant_points(
        self,
        mock_embedder,
        mock_qdrant,
        mock_sync_projection,
    ):
        """Runtime materialization should create Qdrant points and GraphRAG artifact metadata."""

        class StubQdrantClient:
            """轻量 Qdrant stub，避免测试依赖真实向量服务。"""

            def __init__(self):
                self.created_collections = []
                self.upserted_points = []

            def collection_exists(self, collection_name):
                """Pretend that every collection needs to be created for this test."""
                _ = collection_name
                return False

            def create_collection(
                self, collection_name, vectors_config, on_disk_payload
            ):
                """Record collection creation inputs for later assertions."""
                self.created_collections.append(
                    (collection_name, vectors_config, on_disk_payload)
                )
                return True

            def upsert(self, collection_name, points, wait):
                """Capture upserted points without contacting a real Qdrant service."""
                _ = (collection_name, wait)
                self.upserted_points.extend(points)
                return None

        stub_client = StubQdrantClient()
        mock_embedder.return_value = ("hash", TokenHashEmbedder(64))
        mock_qdrant.return_value = stub_client
        mock_sync_projection.return_value = {
            "documents": 2,
            "relations": 2,
            "status": "success",
        }

        payload = {
            "documents": [
                {
                    "id": "kp:1",
                    "kind": "knowledge_point",
                    "title": "数组基础",
                    "content": "数组基础是后续遍历的前置知识。",
                    "url": "",
                    "metadata": {"course_id": 101, "knowledge_point_id": 1},
                },
                {
                    "id": "resource:11",
                    "kind": "resource",
                    "title": "数组入门视频",
                    "content": "讲解数组概念、索引访问和基础遍历。",
                    "url": "https://example.com/array-video",
                    "metadata": {"course_id": 101, "knowledge_point_ids": [1, 2]},
                },
            ]
        }

        artifact_report = student_graphrag_runtime.materialize_course_payload(
            101, payload
        )

        self.assertEqual(
            artifact_report["collection_name"],
            student_graphrag_runtime.collection_name(101),
        )
        self.assertEqual(artifact_report["vector_points"], 2)
        self.assertTrue(artifact_report["neo4j_projection_ready"])
        self.assertEqual(len(stub_client.created_collections), 1)
        self.assertEqual(len(stub_client.upserted_points), 2)
        self.assertEqual(
            stub_client.upserted_points[0].payload["external_id"],
            "kp:1",
        )
        UUID(str(stub_client.upserted_points[0].id))

    @patch("platform_ai.rag.runtime.search_mixin.neo4j_service")
    @patch.object(student_graphrag_runtime, "_collection_exists", return_value=True)
    def test_search_documents_should_error_before_local_fallback_when_neo4j_unavailable(
        self,
        mock_collection_exists,
        mock_neo4j_service,
    ):
        """Neo4j 不可用时应先失败，不能继续用本地向量集合伪装图增强检索。"""
        mock_neo4j_service.is_available = False

        with self.assertRaises(Neo4jUnavailableError):
            student_graphrag_runtime.search_documents(
                course_id=101,
                query="数组基础怎么学",
            )

        mock_collection_exists.assert_not_called()
        mock_neo4j_service.get_driver.assert_not_called()

    @patch("platform_ai.rag.runtime.search_mixin.neo4j_service")
    @patch.object(student_graphrag_runtime, "_collection_exists", return_value=False)
    def test_search_documents_should_error_when_qdrant_collection_missing(
        self,
        _mock_collection_exists,
        mock_neo4j_service,
    ):
        """GraphRAG 检索缺少向量集合时必须直接报错，不能伪装为空命中。"""
        mock_neo4j_service.is_available = True
        mock_neo4j_service.get_driver.return_value = Mock()

        with self.assertRaises(GraphRAGUnavailableError):
            student_graphrag_runtime.search_documents(
                course_id=101,
                query="数组基础怎么学",
            )

    def test_tools_query_context_should_reject_semantic_only_results(self):
        """图查询上下文不能只由语义检索结果构成。"""
        semantic_item = RetrieverResultItem(
            content="数组资源摘要",
            metadata={
                "tool": "semantic_course_search",
                "external_id": "resource:11",
                "title": "数组资源",
                "excerpt": "数组基础讲解。",
                "retrieval_source": "neo4j_graphrag_qdrant",
            },
        )
        tool_result = SimpleNamespace(
            items=[semantic_item],
            metadata={"tools_selected": ["semantic_course_search"]},
        )

        with self.assertRaises(GraphRAGUnavailableError):
            build_tools_query_context(tool_result)

    @patch("platform_ai.rag.student.Resource.objects.filter")
    def test_recommend_resources_for_node_should_return_internal_course_resources(
        self, mock_resource_filter
    ):
        """Node resource recommendations should surface linked internal resources first."""
        mock_resource_filter.return_value.order_by.return_value = [self.resource]
        node_resource_manager = Mock()
        node_resource_manager.filter.return_value.order_by.return_value = [
            self.resource
        ]
        node = SimpleNamespace(
            knowledge_point=self.point_intro,
            resources=node_resource_manager,
            path=SimpleNamespace(course=self.course),
        )

        recommendation = student_learning_rag.recommend_resources_for_node(
            node=node,
            user=SimpleNamespace(id=501),
            mastery_value=0.25,
            completed_resource_ids=set(),
            external_count=0,
        )

        self.assertTrue(recommendation["internal_resources"])
        self.assertEqual(
            recommendation["internal_resources"][0]["resource_id"], self.resource.id
        )
        self.assertEqual(recommendation["external_resources"], [])

    @patch("platform_ai.rag.student.Resource.objects.filter")
    def test_recommend_resources_for_node_should_fallback_to_course_local_resources(
        self, mock_resource_filter
    ):
        """Unbound course resources should still be recommended when they match the node point."""
        local_resource = SimpleNamespace(
            id=12,
            title="数组基础本地视频",
            resource_type="video",
            url="/media/resources/array-local.mp4",
            file=None,
            description="讲解数组基础、索引访问和遍历方式。",
            duration=360,
            sort_order=1,
            chapter_number="1.1",
        )
        empty_query = Mock()
        empty_query.order_by.return_value = []
        course_query = Mock()
        course_query.order_by.return_value = [local_resource]
        mock_resource_filter.side_effect = [empty_query, course_query]
        node_resource_manager = Mock()
        node_resource_manager.filter.return_value.order_by.return_value = []
        node = SimpleNamespace(
            knowledge_point=self.point_intro,
            resources=node_resource_manager,
            path=SimpleNamespace(course=self.course),
        )

        recommendation = student_learning_rag.recommend_resources_for_node(
            node=node,
            user=SimpleNamespace(id=501),
            mastery_value=0.25,
            completed_resource_ids=set(),
            external_count=0,
        )

        self.assertEqual(
            recommendation["internal_resources"][0]["resource_id"],
            local_resource.id,
        )
        self.assertTrue(recommendation["internal_resources"][0]["is_internal"])
