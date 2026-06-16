#!/user/bin/env python
# -*- coding: UTF-8 -*-
'''
RAG 索引状态与系统健康接口回归测试。
@Project : adaptive-edu
@File : test_rag_status_api.py
@Author : Qintsg
@Date : 2026-06-16 00:00
'''

from __future__ import annotations

import json
from datetime import timedelta
from tempfile import TemporaryDirectory
from unittest.mock import patch

from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from courses.models import Course
from knowledge.models import Resource
from users.models import User


class TeacherCourseRagStatusApiTests(APITestCase):
    """验证教师端课程 RAG 状态与重建接口。"""

    def setUp(self) -> None:
        """构造教师、课程和资源上下文。"""
        self.teacher = User.objects.create_user(
            username="rag_status_teacher",
            password="Test123456",
            role="teacher",
        )
        self.other_teacher = User.objects.create_user(
            username="rag_status_other_teacher",
            password="Test123456",
            role="teacher",
        )
        self.admin = User.objects.create_superuser(
            username="rag_status_admin",
            password="Test123456",
            role="admin",
        )
        self.course = Course.objects.create(name="RAG 状态课程", created_by=self.teacher)
        self.other_course = Course.objects.create(name="不可管理 RAG 课程", created_by=self.other_teacher)
        self.resource = Resource.objects.create(
            course=self.course,
            title="待索引资源",
            resource_type="link",
            url="https://edu.qintsg.xyz/rag-status-resource",
            processing_status="ready",
            uploaded_by=self.teacher,
        )
        self.client.force_authenticate(user=self.teacher)

    def write_course_index(self, base_dir: str, *, generated_at: str | None = None) -> None:
        """
        写入临时课程索引文件。

        :param base_dir: 临时 BASE_DIR。
        :param generated_at: 索引生成时间。
        :return: None。
        """
        index_dir = f"{base_dir}/runtime_logs/rag"
        from pathlib import Path

        Path(index_dir).mkdir(parents=True, exist_ok=True)
        payload = {
            "course_id": self.course.id,
            "index_type": "neo4j_qdrant_graphrag_v2",
            "generated_at": generated_at or timezone.now().isoformat(),
            "documents": [
                {
                    "id": f"resource:{self.resource.id}",
                    "kind": "resource",
                    "title": self.resource.title,
                    "content": "资源摘要",
                    "metadata": {"resource_id": self.resource.id},
                }
            ],
        }
        Path(index_dir, f"course_{self.course.id}.json").write_text(
            json.dumps(payload, ensure_ascii=False),
            encoding="utf-8",
        )

    def test_rag_status_should_report_absent_without_index(self) -> None:
        """没有索引文件时应返回 absent。"""
        with TemporaryDirectory() as temp_dir, override_settings(BASE_DIR=temp_dir):
            response = self.client.get(f"/api/teacher/courses/{self.course.id}/rag-status")

        self.assertEqual(response.status_code, 200)
        payload = response.data["data"]
        self.assertEqual(payload["state"], "absent")
        self.assertEqual(payload["resource_count"], 1)
        self.assertEqual(payload["resource_indexed_count"], 0)

    def test_rag_status_should_report_indexed_when_resource_in_index(self) -> None:
        """资源已进入索引且索引较新时应返回 indexed。"""
        with TemporaryDirectory() as temp_dir, override_settings(BASE_DIR=temp_dir):
            self.write_course_index(temp_dir)
            response = self.client.get(f"/api/teacher/courses/{self.course.id}/rag-status")

        self.assertEqual(response.status_code, 200)
        payload = response.data["data"]
        self.assertEqual(payload["state"], "indexed")
        self.assertEqual(payload["document_count"], 1)
        self.assertEqual(payload["resources"][0]["state"], "indexed")

    def test_rag_status_should_report_stale_when_resource_is_newer_than_index(self) -> None:
        """资源更新时间晚于索引时应返回 stale。"""
        old_generated_at = (timezone.now() - timedelta(days=1)).isoformat()

        with TemporaryDirectory() as temp_dir, override_settings(BASE_DIR=temp_dir):
            self.write_course_index(temp_dir, generated_at=old_generated_at)
            response = self.client.get(f"/api/teacher/courses/{self.course.id}/rag-status")

        self.assertEqual(response.status_code, 200)
        payload = response.data["data"]
        self.assertEqual(payload["state"], "stale")
        self.assertEqual(payload["resources"][0]["state"], "stale")

    def test_rag_status_should_report_failed_when_resource_failed(self) -> None:
        """存在处理失败资源时课程状态应返回 failed。"""
        self.resource.processing_status = "failed"
        self.resource.processing_message = "解析失败"
        self.resource.save(update_fields=["processing_status", "processing_message"])

        with TemporaryDirectory() as temp_dir, override_settings(BASE_DIR=temp_dir):
            response = self.client.get(f"/api/teacher/courses/{self.course.id}/rag-status")

        self.assertEqual(response.status_code, 200)
        payload = response.data["data"]
        self.assertEqual(payload["state"], "failed")
        self.assertEqual(payload["resources"][0]["state"], "failed")

    def test_rag_status_should_reject_unmanageable_course(self) -> None:
        """教师不能查看非自己可管理课程的 RAG 状态。"""
        response = self.client.get(f"/api/teacher/courses/{self.other_course.id}/rag-status")

        self.assertEqual(response.status_code, 403)

    @patch("tools.rag_status.threading.Thread")
    def test_rag_rebuild_should_schedule_once_and_block_duplicate(self, mock_thread) -> None:
        """重建接口应调度后台任务，并在 building 时拒绝重复触发。"""
        with TemporaryDirectory() as temp_dir, override_settings(BASE_DIR=temp_dir):
            first_response = self.client.post(f"/api/teacher/courses/{self.course.id}/rag-rebuild")
            second_response = self.client.post(f"/api/teacher/courses/{self.course.id}/rag-rebuild")

        self.assertEqual(first_response.status_code, 200)
        self.assertEqual(second_response.status_code, 409)
        self.assertTrue(first_response.data["data"]["is_building"])
        mock_thread.assert_called_once()

        from tools.rag_status import _BUILDING_COURSE_IDS, _BUILDING_LOCK

        with _BUILDING_LOCK:
            _BUILDING_COURSE_IDS.discard(self.course.id)

    def test_admin_can_read_teacher_course_rag_status(self) -> None:
        """管理员可查看任意课程 RAG 状态。"""
        self.client.force_authenticate(user=self.admin)

        with TemporaryDirectory() as temp_dir, override_settings(BASE_DIR=temp_dir):
            response = self.client.get(f"/api/teacher/courses/{self.course.id}/rag-status")

        self.assertEqual(response.status_code, 200)


class AdminSystemHealthApiTests(APITestCase):
    """验证管理端系统健康接口。"""

    def setUp(self) -> None:
        """构造管理员和普通教师。"""
        self.admin = User.objects.create_superuser(
            username="system_health_admin",
            password="Test123456",
            role="admin",
        )
        self.teacher = User.objects.create_user(
            username="system_health_teacher",
            password="Test123456",
            role="teacher",
        )

    @patch("common.api.admin_system.collect_system_health")
    def test_admin_system_health_should_require_admin(self, mock_collect_health) -> None:
        """普通教师不能访问系统健康接口。"""
        self.client.force_authenticate(user=self.teacher)

        response = self.client.get("/api/admin/system/health")

        self.assertEqual(response.status_code, 403)
        mock_collect_health.assert_not_called()

    @patch("common.api.admin_system.collect_system_health")
    def test_admin_system_health_should_return_collected_payload(self, mock_collect_health) -> None:
        """管理员可获取工具层聚合的健康状态。"""
        mock_collect_health.return_value = {
            "status": "degraded",
            "checks": {
                "db": {"status": "ok"},
                "neo4j": {"status": "disabled"},
                "rag": {"status": "ok"},
                "kt": {"status": "ok"},
                "llm": {"status": "disabled"},
            },
        }
        self.client.force_authenticate(user=self.admin)

        response = self.client.get("/api/admin/system/health")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["data"]["status"], "degraded")
        self.assertEqual(response.data["data"]["checks"]["neo4j"]["status"], "disabled")
