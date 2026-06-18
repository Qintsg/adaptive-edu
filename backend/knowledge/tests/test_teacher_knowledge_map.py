#!/user/bin/env python
# -*- coding: UTF-8 -*-
'''
教师端知识图谱导入接口回归测试。
@Project : adaptive-edu
@File : test_teacher_knowledge_map.py
@Author : Qintsg
@Date : 2026-06-15 00:00
'''

from __future__ import annotations

import io
import json
from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APITestCase

from common.neo4j.service import Neo4jUnavailableError
from courses.models import Course
from knowledge.models import KnowledgePoint, KnowledgeRelation
from users.models import User


class TeacherKnowledgeMapImportTests(APITestCase):
    """验证教师端知识图谱导入的预览与确认流程。"""

    def setUp(self) -> None:
        """构造教师、课程与已有知识点上下文。"""
        self.teacher = User.objects.create_user(
            username="knowledge_teacher_api",
            password="Test123456",
            role="teacher",
        )
        self.course = Course.objects.create(
            name="知识图谱导入课程",
            created_by=self.teacher,
        )
        self.existing_point = KnowledgePoint.objects.create(
            course=self.course,
            name="已有知识点",
            description="旧描述",
            chapter="第一章",
            is_published=True,
        )
        self.client.force_authenticate(user=self.teacher)

    def build_json_upload(self, payload: dict[str, object]) -> SimpleUploadedFile:
        """构造 JSON 上传文件。

        :param payload: 导入载荷。
        :returns: 上传文件对象。
        """
        content = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        return SimpleUploadedFile(
            "knowledge-map.json",
            content,
            content_type="application/json",
        )

    @patch("knowledge.api.teacher.map.neo4j_service.sync_knowledge_graph")
    @patch("knowledge.api.teacher.map.refresh_course_rag_index")
    def test_import_should_return_preview_before_confirmation(
        self,
        mock_refresh_rag,
        mock_sync_graph,
    ) -> None:
        """未确认时应仅返回预览，不写入数据库。"""
        response = self.client.post(
            "/api/teacher/knowledge-map/import",
            {
                "course_id": self.course.id,
                "file": self.build_json_upload(
                    {
                        "nodes": [
                            {
                                "id": "1",
                                "name": "已有知识点",
                                "description": "新描述",
                                "chapter": "第一章",
                            },
                            {
                                "id": "2",
                                "name": "新知识点",
                                "description": "描述",
                                "chapter": "第二章",
                            },
                        ],
                        "edges": [
                            {
                                "source": "1",
                                "target": "2",
                                "relation": "prerequisite",
                            }
                        ],
                    }
                ),
            },
            format="multipart",
        )

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data["data"]["confirm_required"])
        self.assertIn("preview", response.data["data"])
        self.assertEqual(response.data["data"]["preview"]["duplicate_names"], ["已有知识点"])
        self.assertEqual(response.data["data"]["preview"]["row_errors"], [])
        self.assertEqual(response.data["data"]["preview"]["impact_summary"]["question_count"], 0)
        mock_sync_graph.assert_not_called()
        mock_refresh_rag.assert_not_called()
        self.assertEqual(KnowledgePoint.objects.filter(course=self.course).count(), 1)

    @patch("knowledge.api.teacher.map.neo4j_service.sync_knowledge_graph")
    @patch("knowledge.api.teacher.map.refresh_course_rag_index")
    def test_import_should_persist_after_confirmation(
        self,
        mock_refresh_rag,
        mock_sync_graph,
    ) -> None:
        """确认导入后应写入节点与关系。"""
        mock_refresh_rag.return_value = None
        response = self.client.post(
            "/api/teacher/knowledge-map/import",
            {
                "course_id": self.course.id,
                "confirm": "true",
                "file": self.build_json_upload(
                    {
                        "nodes": [
                            {
                                "id": "1",
                                "name": "新的起点",
                                "description": "描述 A",
                                "chapter": "第一章",
                                "point_type": "knowledge",
                                "level": 2,
                                "tags": "重点",
                                "is_published": True,
                            },
                            {
                                "id": "2",
                                "name": "新的终点",
                                "description": "描述 B",
                                "chapter": "第二章",
                                "point_type": "skill",
                                "level": 3,
                                "tags": "难点",
                                "is_published": False,
                            },
                        ],
                        "edges": [
                            {
                                "source": "1",
                                "target": "2",
                                "relation": "related",
                            }
                        ],
                    }
                ),
            },
            format="multipart",
        )

        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.data["data"]["confirm_required"])
        self.assertEqual(response.data["data"]["imported_nodes"], 2)
        self.assertEqual(response.data["data"]["imported_edges"], 1)
        self.assertEqual(KnowledgePoint.objects.filter(course=self.course).count(), 3)
        new_relation = KnowledgeRelation.objects.get(course=self.course, relation_type="related")
        self.assertEqual(new_relation.pre_point.name, "新的起点")
        self.assertEqual(new_relation.post_point.name, "新的终点")
        mock_sync_graph.assert_called_once_with(self.course.id)
        mock_refresh_rag.assert_called()

    @patch("knowledge.api.teacher.map.neo4j_service.sync_knowledge_graph")
    @patch("knowledge.api.teacher.map.refresh_course_rag_index")
    def test_import_should_accept_template_relation_names(
        self,
        mock_refresh_rag,
        mock_sync_graph,
    ) -> None:
        """模板中的 from_point_name/to_point_name 关系应能确认入库。"""
        mock_refresh_rag.return_value = None
        response = self.client.post(
            "/api/teacher/knowledge-map/import",
            {
                "course_id": self.course.id,
                "confirm": "true",
                "file": self.build_json_upload(
                    {
                        "knowledge_points": [
                            {"id": "a", "name": "模板起点", "description": "A"},
                            {"id": "b", "name": "模板终点", "description": "B"},
                        ],
                        "relations": [
                            {
                                "from_point_name": "模板起点",
                                "to_point_name": "模板终点",
                                "relation_type": "prerequisite",
                            }
                        ],
                    }
                ),
            },
            format="multipart",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["data"]["imported_edges"], 1)
        self.assertTrue(
            KnowledgeRelation.objects.filter(
                course=self.course,
                pre_point__name="模板起点",
                post_point__name="模板终点",
            ).exists()
        )
        mock_sync_graph.assert_called_once_with(self.course.id)
        mock_refresh_rag.assert_called()

    @patch("knowledge.api.teacher.map.neo4j_service.sync_knowledge_graph")
    @patch("knowledge.api.teacher.map.refresh_course_rag_index")
    def test_import_should_accept_export_relation_ids(
        self,
        mock_refresh_rag,
        mock_sync_graph,
    ) -> None:
        """导出 JSON 中的 from_point_id/to_point_id 关系应可回灌。"""
        mock_refresh_rag.return_value = None
        response = self.client.post(
            "/api/teacher/knowledge-map/import",
            {
                "course_id": self.course.id,
                "confirm": "true",
                "file": self.build_json_upload(
                    {
                        "knowledge_points": [
                            {"id": 101, "name": "导出起点", "description": "A"},
                            {"id": 102, "name": "导出终点", "description": "B"},
                        ],
                        "relations": [
                            {
                                "from_point_id": 101,
                                "to_point_id": 102,
                                "relation_type": "related",
                            }
                        ],
                    }
                ),
            },
            format="multipart",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["data"]["imported_edges"], 1)
        self.assertTrue(
            KnowledgeRelation.objects.filter(
                course=self.course,
                relation_type="related",
                pre_point__name="导出起点",
                post_point__name="导出终点",
            ).exists()
        )
        mock_sync_graph.assert_called_once_with(self.course.id)
        mock_refresh_rag.assert_called()

    @patch("knowledge.api.teacher.map.neo4j_service.sync_knowledge_graph")
    @patch("knowledge.api.teacher.map.refresh_course_rag_index")
    def test_import_should_report_row_errors_and_block_confirmation(
        self,
        mock_refresh_rag,
        mock_sync_graph,
    ) -> None:
        """导入文件存在无效关系时应给出逐行错误并拒绝确认入库。"""
        payload = {
            "nodes": [
                {
                    "id": "1",
                    "name": "导入起点",
                    "description": "描述",
                    "chapter": "第一章",
                }
            ],
            "edges": [
                {
                    "source": "1",
                    "target": "missing",
                    "relation": "prerequisite",
                }
            ],
        }
        preview_response = self.client.post(
            "/api/teacher/knowledge-map/import",
            {
                "course_id": self.course.id,
                "file": self.build_json_upload(payload),
            },
            format="multipart",
        )

        self.assertEqual(preview_response.status_code, 200)
        preview = preview_response.data["data"]["preview"]
        self.assertFalse(preview["can_confirm"])
        self.assertEqual(preview["row_errors"][0]["scope"], "relation")
        self.assertIn("关系端点", preview["row_errors"][0]["message"])

        confirm_response = self.client.post(
            "/api/teacher/knowledge-map/import",
            {
                "course_id": self.course.id,
                "confirm": "true",
                "file": self.build_json_upload(payload),
            },
            format="multipart",
        )

        self.assertEqual(confirm_response.status_code, 400)
        self.assertEqual(KnowledgePoint.objects.filter(course=self.course).count(), 1)
        mock_sync_graph.assert_not_called()
        mock_refresh_rag.assert_not_called()

    @patch("knowledge.api.teacher.map.neo4j_service.sync_knowledge_graph")
    @patch("knowledge.api.teacher.helpers.clear_course_rag_runtime_artifacts")
    @patch(
        "knowledge.api.teacher.map.refresh_course_rag_index",
        side_effect=Neo4jUnavailableError("neo4j down"),
    )
    def test_graph_save_should_return_503_and_rollback_when_refresh_fails(
        self,
        _mock_refresh_rag,
        mock_clear_artifacts,
        mock_sync_graph,
    ) -> None:
        """整图保存刷新 GraphRAG 时 Neo4j 故障应回滚数据库改动。"""
        end_point = KnowledgePoint.objects.create(
            course=self.course,
            name="刷新失败终点",
            chapter="第二章",
        )
        response = self.client.post(
            "/api/teacher/knowledge-map/save",
            {
                "course_id": self.course.id,
                "nodes": [
                    {"id": self.existing_point.id, "name": self.existing_point.name, "description": "刷新失败描述"},
                    {"id": end_point.id, "name": end_point.name},
                ],
                "edges": [
                    {
                        "source": self.existing_point.id,
                        "target": end_point.id,
                        "relation_type": "related",
                    }
                ],
            },
            format="json",
        )

        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.data["error"]["type"], "NEO4J_UNAVAILABLE")
        self.existing_point.refresh_from_db()
        self.assertEqual(self.existing_point.description, "旧描述")
        self.assertEqual(KnowledgeRelation.objects.filter(course=self.course).count(), 0)
        self.assertEqual(mock_sync_graph.call_count, 2)
        mock_sync_graph.assert_any_call(self.course.id)
        mock_clear_artifacts.assert_called_once_with(self.course.id)

    @patch("tools.rag_index.refresh_rag_corpus", side_effect=RuntimeError("qdrant broken"))
    @patch("knowledge.api.teacher.map.neo4j_service.sync_knowledge_graph")
    @patch("knowledge.api.teacher.helpers.clear_course_rag_runtime_artifacts")
    def test_graph_save_should_return_503_and_rollback_when_refresh_runtime_fails(
        self,
        mock_clear_artifacts,
        mock_sync_graph,
        _mock_refresh_rag_corpus,
    ) -> None:
        """整图保存刷新 GraphRAG 任意运行时失败也应回滚数据库改动。"""
        end_point = KnowledgePoint.objects.create(
            course=self.course,
            name="运行时失败终点",
            chapter="第二章",
        )
        response = self.client.post(
            "/api/teacher/knowledge-map/save",
            {
                "course_id": self.course.id,
                "nodes": [
                    {"id": self.existing_point.id, "name": self.existing_point.name, "description": "运行时失败描述"},
                    {"id": end_point.id, "name": end_point.name},
                ],
                "edges": [
                    {
                        "source": self.existing_point.id,
                        "target": end_point.id,
                        "relation_type": "related",
                    }
                ],
            },
            format="json",
        )

        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.data["error"]["type"], "NEO4J_UNAVAILABLE")
        self.existing_point.refresh_from_db()
        self.assertEqual(self.existing_point.description, "旧描述")
        self.assertEqual(KnowledgeRelation.objects.filter(course=self.course).count(), 0)
        self.assertEqual(mock_sync_graph.call_count, 2)
        mock_sync_graph.assert_any_call(self.course.id)
        mock_clear_artifacts.assert_called_once_with(self.course.id)

    @patch("knowledge.api.teacher.relation.neo4j_service.sync_single_relation")
    @patch("knowledge.api.teacher.relation.refresh_course_rag_index")
    def test_relation_create_should_reject_prerequisite_cycle(
        self,
        mock_refresh_rag,
        mock_sync_relation,
    ) -> None:
        """新增先修关系时后端应阻止形成环路。"""
        start_point = KnowledgePoint.objects.create(
            course=self.course,
            name="起点",
            chapter="第一章",
        )
        end_point = KnowledgePoint.objects.create(
            course=self.course,
            name="终点",
            chapter="第二章",
        )
        KnowledgeRelation.objects.create(
            course=self.course,
            pre_point=start_point,
            post_point=end_point,
            relation_type="prerequisite",
        )

        response = self.client.post(
            "/api/teacher/knowledge-relations/create",
            {
                "course_id": self.course.id,
                "from_point_id": end_point.id,
                "to_point_id": start_point.id,
                "relation_type": "prerequisite",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(KnowledgeRelation.objects.filter(course=self.course).count(), 1)
        mock_sync_relation.assert_not_called()
        mock_refresh_rag.assert_not_called()

    @patch("knowledge.api.teacher.relation.neo4j_service.sync_single_relation")
    @patch("knowledge.api.teacher.relation.refresh_course_rag_index")
    def test_relation_create_should_reject_unmanageable_course(
        self,
        mock_refresh_rag,
        mock_sync_relation,
    ) -> None:
        """教师不能在非自己可管理课程下创建关系。"""
        other_teacher = User.objects.create_user(
            username="knowledge_other_relation_creator",
            password="Test123456",
            role="teacher",
        )
        other_course = Course.objects.create(
            name="不可管理课程",
            created_by=other_teacher,
        )
        other_start = KnowledgePoint.objects.create(course=other_course, name="不可管理起点")
        other_end = KnowledgePoint.objects.create(course=other_course, name="不可管理终点")

        response = self.client.post(
            "/api/teacher/knowledge-relations/create",
            {
                "course_id": other_course.id,
                "from_point_id": other_start.id,
                "to_point_id": other_end.id,
                "relation_type": "related",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 403)
        self.assertFalse(KnowledgeRelation.objects.filter(course=other_course).exists())
        mock_sync_relation.assert_not_called()
        mock_refresh_rag.assert_not_called()

    @patch("knowledge.api.teacher.relation.neo4j_service.sync_knowledge_graph")
    @patch("knowledge.api.teacher.relation.refresh_course_rag_index")
    def test_relation_create_should_update_existing_relation_type(
        self,
        mock_refresh_rag,
        mock_sync_graph,
    ) -> None:
        """同一对知识点再次提交关系时应更新类型，支撑前端关系编辑。"""
        mock_refresh_rag.return_value = None
        start_point = KnowledgePoint.objects.create(
            course=self.course,
            name="编辑起点",
            chapter="第一章",
        )
        end_point = KnowledgePoint.objects.create(
            course=self.course,
            name="编辑终点",
            chapter="第二章",
        )
        relation = KnowledgeRelation.objects.create(
            course=self.course,
            pre_point=start_point,
            post_point=end_point,
            relation_type="prerequisite",
        )

        with patch("knowledge.api.teacher.relation.invalidate_course_knowledge_map_cache") as mock_invalidate:
            response = self.client.post(
                "/api/teacher/knowledge-relations/create",
                {
                    "course_id": self.course.id,
                    "from_point_id": start_point.id,
                    "to_point_id": end_point.id,
                    "relation_type": "related",
                },
                format="json",
            )

        self.assertEqual(response.status_code, 200)
        relation.refresh_from_db()
        self.assertEqual(relation.relation_type, "related")
        self.assertFalse(response.data["data"]["created"])
        self.assertTrue(response.data["data"]["updated"])
        mock_sync_graph.assert_called_once_with(self.course.id)
        mock_invalidate.assert_called_once_with(self.course.id)
        mock_refresh_rag.assert_called_once_with(self.course.id)

    @patch("knowledge.api.teacher.relation.neo4j_service.sync_knowledge_graph")
    @patch("knowledge.api.teacher.relation.refresh_course_rag_index")
    def test_relation_update_should_replace_endpoints_atomically(
        self,
        mock_refresh_rag,
        mock_sync_graph,
    ) -> None:
        """关系编辑应通过 PUT 一次性更新端点和类型。"""
        mock_refresh_rag.return_value = None
        start_point = KnowledgePoint.objects.create(course=self.course, name="原起点")
        middle_point = KnowledgePoint.objects.create(course=self.course, name="原终点")
        end_point = KnowledgePoint.objects.create(course=self.course, name="新终点")
        relation = KnowledgeRelation.objects.create(
            course=self.course,
            pre_point=start_point,
            post_point=middle_point,
            relation_type="prerequisite",
        )

        response = self.client.put(
            f"/api/teacher/knowledge-relations/{relation.id}",
            {
                "from_point_id": start_point.id,
                "to_point_id": end_point.id,
                "relation_type": "related",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        relation.refresh_from_db()
        self.assertEqual(relation.pre_point, start_point)
        self.assertEqual(relation.post_point, end_point)
        self.assertEqual(relation.relation_type, "related")
        self.assertEqual(KnowledgeRelation.objects.filter(course=self.course).count(), 1)
        mock_sync_graph.assert_called_once_with(self.course.id)
        mock_refresh_rag.assert_called_once_with(self.course.id)

    @patch(
        "tools.rag_index.refresh_rag_corpus",
        side_effect=Neo4jUnavailableError("neo4j down"),
    )
    def test_build_rag_index_should_return_503_when_neo4j_unavailable(
        self,
        _mock_refresh_rag,
    ) -> None:
        """教师手动构建 GraphRAG 索引时 Neo4j 不可用应返回统一 503。"""
        response = self.client.post(
            "/api/teacher/knowledge-map/build-rag-index",
            {"course_id": self.course.id},
            format="json",
        )

        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.data["error"]["type"], "NEO4J_UNAVAILABLE")

    @patch(
        "tools.rag_index.refresh_rag_corpus",
        side_effect=RuntimeError("qdrant broken"),
    )
    def test_build_rag_index_should_return_503_when_runtime_fails(
        self,
        _mock_refresh_rag,
    ) -> None:
        """教师手动构建 GraphRAG 索引运行时失败也应返回统一 503。"""
        response = self.client.post(
            "/api/teacher/knowledge-map/build-rag-index",
            {"course_id": self.course.id},
            format="json",
        )

        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.data["error"]["type"], "NEO4J_UNAVAILABLE")

    @patch("knowledge.api.teacher.relation.neo4j_service.delete_relation_neo4j")
    @patch("knowledge.api.teacher.relation.refresh_course_rag_index")
    def test_relation_delete_should_reject_unmanageable_course(
        self,
        mock_refresh_rag,
        mock_delete_relation,
    ) -> None:
        """教师不能删除非自己可管理课程下的关系。"""
        other_teacher = User.objects.create_user(
            username="knowledge_other_teacher",
            password="Test123456",
            role="teacher",
        )
        other_course = Course.objects.create(
            name="其他教师课程",
            created_by=other_teacher,
        )
        other_start = KnowledgePoint.objects.create(course=other_course, name="其他起点")
        other_end = KnowledgePoint.objects.create(course=other_course, name="其他终点")
        other_relation = KnowledgeRelation.objects.create(
            course=other_course,
            pre_point=other_start,
            post_point=other_end,
            relation_type="related",
        )

        response = self.client.delete(f"/api/teacher/knowledge-relations/{other_relation.id}")

        self.assertEqual(response.status_code, 403)
        self.assertTrue(KnowledgeRelation.objects.filter(id=other_relation.id).exists())
        mock_delete_relation.assert_not_called()
        mock_refresh_rag.assert_not_called()

    @patch("knowledge.api.teacher.map.neo4j_service.sync_knowledge_graph")
    @patch("knowledge.api.teacher.map.refresh_course_rag_index")
    def test_graph_save_should_reject_prerequisite_cycle_before_mutation(
        self,
        mock_refresh_rag,
        mock_sync_graph,
    ) -> None:
        """整图保存也应复用环路校验，失败时不删除现有关联。"""
        start_point = KnowledgePoint.objects.create(course=self.course, name="保存起点")
        end_point = KnowledgePoint.objects.create(course=self.course, name="保存终点")
        existing_relation = KnowledgeRelation.objects.create(
            course=self.course,
            pre_point=start_point,
            post_point=end_point,
            relation_type="prerequisite",
        )

        response = self.client.post(
            "/api/teacher/knowledge-map/save",
            {
                "course_id": self.course.id,
                "nodes": [
                    {"id": start_point.id, "name": start_point.name},
                    {"id": end_point.id, "name": end_point.name},
                ],
                "edges": [
                    {"source": start_point.id, "target": end_point.id, "relation_type": "prerequisite"},
                    {"source": end_point.id, "target": start_point.id, "relation_type": "prerequisite"},
                ],
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertTrue(KnowledgeRelation.objects.filter(id=existing_relation.id).exists())
        self.assertEqual(KnowledgeRelation.objects.filter(course=self.course).count(), 1)
        mock_sync_graph.assert_not_called()
        mock_refresh_rag.assert_not_called()
