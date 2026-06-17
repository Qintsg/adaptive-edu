#!/user/bin/env python
# -*- coding: UTF-8 -*-
'''
管理员操作日志 API 测试。
@Project : adaptive-edu
@File : test_admin_logs_api.py
@Author : Qintsg
@Date : 2026-06-17
'''

from __future__ import annotations

import csv
import io

from rest_framework import status
from rest_framework.test import APITestCase

from logs.runtime.descriptions import generate_operation_description
from logs.models import OperationLog
from users.models import User


class AdminLogsAPITests(APITestCase):
    """管理员日志 API 回归测试。"""

    def setUp(self) -> None:
        """创建管理员与日志归属用户。"""
        self.admin = User.objects.create_superuser(
            username='admin_logs_manager',
            password='AdminPassword123',
            role='admin',
        )
        self.actor = User.objects.create_user(
            username='log_actor',
            password='TestPassword123',
            role='teacher',
        )
        self.client.force_authenticate(user=self.admin)

    def test_export_logs_should_filter_level_and_neutralize_csv_formulas(self) -> None:
        """日志导出应复用 level 筛选并中和 CSV 公式前缀。"""
        OperationLog.objects.create(
            user=self.actor,
            action_type='read',
            module='courses',
            request_path='/api/courses',
            description='正常成功日志',
            is_success=True,
        )
        failed_log = OperationLog.objects.create(
            user=self.actor,
            action_type='export',
            module='logs',
            request_path='/api/admin/logs/export',
            description='=HYPERLINK("http://example.test")',
            is_success=False,
            error_message='+导出失败',
        )

        response = self.client.get('/api/admin/logs/export', {'level': 'error'})

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        content = response.content.decode('utf-8-sig')
        rows = list(csv.reader(io.StringIO(content)))
        data_rows = rows[1:]
        self.assertEqual(len(data_rows), 1)
        self.assertEqual(data_rows[0][0], str(failed_log.id))
        self.assertEqual(data_rows[0][6], '否')
        self.assertTrue(data_rows[0][5].startswith("'="))
        self.assertTrue(data_rows[0][7].startswith("'+"))
        self.assertNotIn('正常成功日志', content)

    def test_list_logs_should_accept_legacy_action_filter(self) -> None:
        """日志列表应兼容 action 查询参数并按操作类型筛选。"""
        OperationLog.objects.create(
            user=self.actor,
            action_type='read',
            module='courses',
            request_path='/api/courses',
            description='课程查询日志',
            is_success=True,
        )
        exported_log = OperationLog.objects.create(
            user=self.actor,
            action_type='export',
            module='logs',
            request_path='/api/admin/logs/export',
            description='日志导出记录',
            is_success=True,
        )

        response = self.client.get('/api/admin/logs', {'action': 'export'})

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        payload = response.json()['data']
        self.assertEqual(payload['count'], 1)
        self.assertEqual(payload['results'][0]['id'], exported_log.id)

    def test_user_enable_disable_paths_should_have_governance_descriptions(self) -> None:
        """用户单条启停日志应落到治理动作描述，而不是泛化 POST。"""
        enable_request = type(
            'Request',
            (),
            {'path': '/api/admin/users/12/enable', 'method': 'POST'},
        )()
        disable_request = type(
            'Request',
            (),
            {'path': '/api/admin/users/12/disable', 'method': 'POST'},
        )()

        self.assertEqual(generate_operation_description(enable_request, 'create', 'users'), '启用用户')
        self.assertEqual(generate_operation_description(disable_request, 'create', 'users'), '停用用户')
