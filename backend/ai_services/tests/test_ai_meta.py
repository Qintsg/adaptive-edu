#!/user/bin/env python
# -*- coding: UTF-8 -*-
'''
AI 透明化元信息工具单测。
@Project : adaptive-edu
@File : test_ai_meta.py
@Author : Qintsg
@Date : 2026-06-17 00:00
'''

from django.test import SimpleTestCase

from ai_services.services.ai_meta import attach_ai_meta, attach_degraded_ai_meta


class AIMetaTests(SimpleTestCase):
    """AI 透明化元信息工具测试。"""

    def test_attach_ai_meta_should_count_sources(self) -> None:
        """
        默认元信息应按 sources 统计证据数量。

        :return: None。
        """
        payload = attach_ai_meta({"answer": "ok", "sources": [{"id": 1}, {"id": 2}]})

        self.assertFalse(payload["ai_meta"]["degraded"])
        self.assertEqual(payload["ai_meta"]["source_count"], 2)
        self.assertEqual(payload["ai_meta"]["degrade_reason"], "")

    def test_attach_degraded_ai_meta_should_keep_reason_label(self) -> None:
        """
        降级元信息应保留稳定 reason 和人话标签。

        :return: None。
        """
        payload = attach_degraded_ai_meta({"answer": "fallback"}, reason="no_llm_key")

        self.assertTrue(payload["ai_meta"]["degraded"])
        self.assertEqual(payload["ai_meta"]["degrade_reason"], "no_llm_key")
        self.assertIn("LLM Key", payload["ai_meta"]["label"])
