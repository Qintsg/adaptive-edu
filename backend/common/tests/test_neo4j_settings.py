#!/user/bin/env python
# -*- coding: UTF-8 -*-
'''
Neo4j 强依赖配置回归测试。
@Project : adaptive-edu
@File : test_neo4j_settings.py
@Author : Qintsg
@Date : 2026-06-18 00:00
'''

from __future__ import annotations

import os
from unittest.mock import patch

from django.test import SimpleTestCase, override_settings

from adaptive_edu_api.settings_ai import _load_graph_and_resource_settings
from common.neo4j.base import get_required_neo4j_settings, is_neo4j_configured


def _config_value(_section: str, _key: str, default: str) -> str:
    """
    返回字符串配置默认值。
    :param _section: 配置段名。
    :param _key: 配置键名。
    :param default: 默认值。
    :return: 默认值。
    """
    return default


def _config_int(_section: str, _key: str, default: int) -> int:
    """
    返回整数配置默认值。
    :param _section: 配置段名。
    :param _key: 配置键名。
    :param default: 默认值。
    :return: 默认值。
    """
    return default


def _env_config_bool(
    _env_name: str,
    _section: str,
    _key: str,
    default: bool,
) -> bool:
    """
    返回布尔配置默认值。
    :param _env_name: 环境变量名。
    :param _section: 配置段名。
    :param _key: 配置键名。
    :param default: 默认值。
    :return: 默认值。
    """
    return default


class Neo4jSettingsContractTests(SimpleTestCase):
    """验证 Neo4j 未显式配置时不会获得隐式默认连接参数。"""

    def test_graph_settings_should_not_invent_neo4j_defaults(self) -> None:
        """缺少环境变量时 Neo4j 三项配置必须保持空值。"""
        with patch.dict(
            os.environ,
            {
                "NEO4J_BOLT_URL": "",
                "NEO4J_USERNAME": "",
                "NEO4J_PASSWORD": "",
            },
            clear=False,
        ):
            settings_values = _load_graph_and_resource_settings(
                _config_value,
                _config_int,
                _env_config_bool,
            )

        self.assertEqual(settings_values["NEO4J_BOLT_URL"], "")
        self.assertEqual(settings_values["NEO4J_USERNAME"], "")
        self.assertEqual(settings_values["NEO4J_PASSWORD"], "")

    @override_settings(
        NEO4J_BOLT_URL="",
        NEO4J_USERNAME="neo4j",
        NEO4J_PASSWORD="secret",
    )
    def test_partial_neo4j_settings_should_be_unconfigured(self) -> None:
        """任一必填项为空时应视为未配置。"""
        self.assertEqual(get_required_neo4j_settings(), ("", "neo4j", "secret"))
        self.assertFalse(is_neo4j_configured())

    @override_settings(
        NEO4J_BOLT_URL="bolt://127.0.0.1:7687",
        NEO4J_USERNAME="neo4j",
        NEO4J_PASSWORD="secret",
    )
    def test_complete_neo4j_settings_should_be_configured(self) -> None:
        """三项必填项齐全时才视为已配置。"""
        self.assertTrue(is_neo4j_configured())
