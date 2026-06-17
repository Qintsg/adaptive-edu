#!/user/bin/env python
# -*- coding: UTF-8 -*-
'''
学生端 AI 聊天 HTTP 接口回归测试。
@Project : adaptive-edu
@File : test_chat_api.py
@Author : Qintsg
@Date : 2026-05-29 00:00
'''

from unittest.mock import patch

from rest_framework.test import APITestCase

from users.models import User


class StudentAIChatApiTests(APITestCase):
    """学生端 AI 聊天接口测试。"""

    def setUp(self) -> None:
        """
        创建学生用户并登录测试客户端。

        :return: None。
        """
        self.student = User.objects.create_user(
            username="ai_chat_student",
            password="Test123456",
            role="student",
        )
        self.client.force_authenticate(user=self.student)

    def test_knowledge_query_empty_payload_should_return_bad_request(self) -> None:
        """
        图谱问答兼容入口空问题应返回 400，而不是装饰视图互调导致 500。

        :return: None。
        """
        response = self.client.post(
            "/api/student/ai/knowledge-query",
            {},
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data["msg"], "请输入问题")

    @patch("ai_services.api.student.chat.llm_facade")
    def test_chat_without_course_context_should_mark_rag_miss(self, mock_llm_facade) -> None:
        """
        未提供课程图谱上下文时，通用回答必须暴露降级标识。

        :return: None。
        """
        mock_llm_facade.is_available = False
        response = self.client.post(
            "/api/student/ai/chat",
            {"question": "如何复习数组？"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        payload = response.data["data"]
        self.assertEqual(payload["mode"], "llm_fallback")
        self.assertTrue(payload["ai_meta"]["degraded"])
        self.assertEqual(payload["ai_meta"]["degrade_reason"], "rag_miss")

    @patch("ai_services.api.student.chat.llm_facade")
    def test_chat_without_course_context_should_mark_rag_miss_when_llm_available(self, mock_llm_facade) -> None:
        """
        LLM 可用但没有课程图谱上下文时，仍必须标识为 RAG 未命中。

        :return: None。
        """
        mock_llm_facade.is_available = True
        mock_llm_facade.call_with_fallback.return_value = {"reply": "通用复习建议"}

        response = self.client.post(
            "/api/student/ai/chat",
            {"question": "如何复习数组？"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        payload = response.data["data"]
        self.assertEqual(payload["reply"], "通用复习建议")
        self.assertTrue(payload["ai_meta"]["degraded"])
        self.assertEqual(payload["ai_meta"]["degrade_reason"], "rag_miss")
