"""用户认证与激活码 API 测试。"""

from __future__ import annotations

from datetime import timedelta

from rest_framework import status
from rest_framework.test import APITestCase
from django.utils import timezone

from users.models import ActivationCode, User


class AuthAPITests(APITestCase):
    """认证 API 测试。"""

    def test_register_student(self):
        """测试学生注册。"""
        response = self.client.post('/api/auth/register', {
            'username': 'new_student',
            'password': 'TestPassword123!@#',
            'email': 'student@test.com',
            'role': 'student'
        })
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['data']['role'], 'student')
        self.assertIn('token', response.data['data'])

    def test_register_student_should_reject_weak_password(self):
        """学生注册应复用统一密码策略。"""
        response = self.client.post('/api/auth/register', {
            'username': 'weak_student',
            'password': 'lowercaseonly',
            'email': 'weak-student@test.com',
            'role': 'student'
        })

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('密码', response.data['msg'])

    def test_register_teacher_without_activation_code(self):
        """测试教师注册无激活码失败。"""
        response = self.client.post('/api/auth/register', {
            'username': 'new_teacher',
            'password': 'TestPassword123!@#',
            'email': 'teacher@test.com',
            'role': 'teacher'
        })
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_register_teacher_with_activation_code(self):
        """测试教师使用激活码注册。"""
        admin = User.objects.create_superuser(
            username='admin',
            password='AdminPassword123',
            role='admin'
        )
        activation_code = ActivationCode.objects.create(
            code='TESTCODE',
            code_type='teacher',
            created_by=admin
        )

        response = self.client.post('/api/auth/register', {
            'username': 'new_teacher',
            'password': 'TestPassword123!@#',
            'email': 'teacher@test.com',
            'role': 'teacher',
            'activation_code': 'TESTCODE'
        })
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

        activation_code.refresh_from_db()
        self.assertTrue(activation_code.is_used)

    def test_login(self):
        """测试登录。"""
        User.objects.create_user(
            username='testuser',
            password='TestPassword123',
            role='student'
        )
        response = self.client.post('/api/auth/login', {
            'username': 'testuser',
            'password': 'TestPassword123'
        })
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('token', response.data['data'])

    def test_login_wrong_password(self):
        """测试密码错误登录。"""
        User.objects.create_user(
            username='testuser',
            password='TestPassword123',
            role='student'
        )
        response = self.client.post('/api/auth/login', {
            'username': 'testuser',
            'password': 'WrongPassword'
        })
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_userinfo(self):
        """测试获取用户信息。"""
        user = User.objects.create_user(
            username='testuser',
            password='TestPassword123',
            email='test@test.com',
            role='student'
        )
        self.client.force_authenticate(user=user)

        response = self.client.get('/api/auth/userinfo')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['data']['username'], 'testuser')

    def test_update_userinfo(self):
        """测试更新用户信息。"""
        user = User.objects.create_user(
            username='testuser',
            password='TestPassword123',
            role='student'
        )
        self.client.force_authenticate(user=user)

        response = self.client.put('/api/auth/userinfo/update', {
            'email': 'newemail@test.com',
            'real_name': '张三',
            'student_id': '20240001'
        })
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        user.refresh_from_db()
        self.assertEqual(user.email, 'newemail@test.com')
        self.assertEqual(user.real_name, '张三')
        self.assertEqual(user.student_id, '20240001')


class AdminUserManagementAPITests(APITestCase):
    """管理员用户管理 API 回归测试。"""

    def setUp(self):
        """创建管理员并登录管理端接口上下文。"""
        self.admin = User.objects.create_superuser(
            username='admin_user_manager',
            password='AdminPassword123',
            role='admin',
        )
        self.client.force_authenticate(user=self.admin)

    def test_create_users_without_email_should_store_null_email(self):
        """缺省或空邮箱不应占用唯一索引导致后续创建 500。"""
        first_response = self.client.post(
            '/api/admin/users/create',
            {
                'username': 'managed_no_email_1',
                'password': 'TestPassword123',
                'role': 'student',
            },
            format='json',
        )
        second_response = self.client.post(
            '/api/admin/users/create',
            {
                'username': 'managed_no_email_2',
                'password': 'TestPassword123',
                'role': 'student',
                'email': '',
            },
            format='json',
        )

        self.assertEqual(first_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(second_response.status_code, status.HTTP_201_CREATED)
        self.assertIsNone(User.objects.get(username='managed_no_email_1').email)
        self.assertIsNone(User.objects.get(username='managed_no_email_2').email)

    def test_create_user_should_reject_weak_password(self):
        """管理员创建用户应复用统一密码策略。"""
        response = self.client.post(
            '/api/admin/users/create',
            {
                'username': 'managed_weak_password',
                'password': 'lowercaseonly',
                'role': 'student',
            },
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('密码不符合安全策略', response.data['msg'])

    def test_create_user_with_duplicate_email_should_return_400(self):
        """重复非空邮箱应以 400 返回，而不是泄漏数据库 IntegrityError。"""
        User.objects.create_user(
            username='existing_email_user',
            password='TestPassword123',
            role='student',
            email='dup@example.com',
        )

        response = self.client.post(
            '/api/admin/users/create',
            {
                'username': 'managed_duplicate_email',
                'password': 'TestPassword123',
                'role': 'student',
                'email': 'dup@example.com',
            },
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data['msg'], '邮箱已存在')

    def test_update_current_admin_with_same_role_should_allow_profile_fields(self):
        """前端编辑当前管理员时会带原角色，后端只应禁止真实角色变化。"""
        response = self.client.put(
            f'/api/admin/users/{self.admin.id}/update',
            {
                'email': 'admin-self@example.com',
                'real_name': '当前管理员',
                'role': 'admin',
            },
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.admin.refresh_from_db()
        self.assertEqual(self.admin.email, 'admin-self@example.com')
        self.assertEqual(self.admin.real_name, '当前管理员')
        self.assertEqual(self.admin.role, 'admin')

    def test_update_current_admin_should_reject_role_change(self):
        """当前管理员仍不能把自身角色改为低权限角色。"""
        response = self.client.put(
            f'/api/admin/users/{self.admin.id}/update',
            {
                'email': 'admin-self@example.com',
                'role': 'teacher',
            },
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data['msg'], '不能修改自己的角色')
        self.admin.refresh_from_db()
        self.assertEqual(self.admin.role, 'admin')

    def test_export_users_should_respect_list_filters(self):
        """用户导出应复用列表筛选，避免导出当前筛选按钮失真。"""
        User.objects.create_user(
            username='export_teacher_hit',
            password='TestPassword123',
            role='teacher',
            real_name='导出命中教师',
        )
        User.objects.create_user(
            username='export_teacher_miss',
            password='TestPassword123',
            role='teacher',
            real_name='普通教师',
        )
        User.objects.create_user(
            username='export_student_miss',
            password='TestPassword123',
            role='student',
            real_name='导出命中学生',
        )

        response = self.client.get('/api/admin/users/export', {'role': 'teacher', 'query': '命中'})

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        content = response.content.decode('utf-8-sig')
        self.assertIn('export_teacher_hit', content)
        self.assertNotIn('export_teacher_miss', content)
        self.assertNotIn('export_student_miss', content)

    def test_export_users_should_neutralize_csv_formula_prefixes(self):
        """用户导出应中和可能触发表格公式执行的文本。"""
        User.objects.create_user(
            username='formula_user',
            password='TestPassword123',
            role='teacher',
            real_name='=HYPERLINK("http://example.test")',
            student_id='+001',
        )

        response = self.client.get('/api/admin/users/export', {'query': 'formula_user'})

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        content = response.content.decode('utf-8-sig')
        self.assertIn('\'=HYPERLINK(""http://example.test"")', content)
        self.assertIn("'+001", content)

    def test_batch_delete_users_should_exclude_current_admin_with_string_id(self):
        """批量删除应在 ID 类型规整后排除当前管理员。"""
        target_user = User.objects.create_user(
            username='batch_delete_target',
            password='TestPassword123',
            role='student',
        )

        response = self.client.post(
            '/api/admin/users/batch-delete',
            {'user_ids': [str(self.admin.id), str(target_user.id), 'not-a-number']},
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['data']['deleted_count'], 1)
        self.assertTrue(User.objects.filter(id=self.admin.id).exists())
        self.assertFalse(User.objects.filter(id=target_user.id).exists())

    def test_batch_status_should_exclude_current_admin_and_update_targets(self):
        """批量启停应排除当前管理员并更新目标用户。"""
        target_user = User.objects.create_user(
            username='batch_status_target',
            password='TestPassword123',
            role='teacher',
            is_active=True,
        )

        response = self.client.post(
            '/api/admin/users/batch-status',
            {'user_ids': [str(self.admin.id), str(target_user.id)], 'is_active': False},
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['data']['updated_count'], 1)
        self.admin.refresh_from_db()
        target_user.refresh_from_db()
        self.assertTrue(self.admin.is_active)
        self.assertFalse(target_user.is_active)

    def test_batch_status_should_accept_explicit_false_string(self):
        """批量启停应接受明确的 false 字符串状态。"""
        target_user = User.objects.create_user(
            username='batch_status_false_target',
            password='TestPassword123',
            role='teacher',
            is_active=True,
        )

        response = self.client.post(
            '/api/admin/users/batch-status',
            {'user_ids': [target_user.id], 'is_active': 'false'},
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        target_user.refresh_from_db()
        self.assertFalse(target_user.is_active)

    def test_batch_status_should_reject_invalid_status_string(self):
        """批量启停应拒绝无法识别的状态字符串，避免误停用。"""
        target_user = User.objects.create_user(
            username='batch_status_invalid_target',
            password='TestPassword123',
            role='teacher',
            is_active=True,
        )

        response = self.client.post(
            '/api/admin/users/batch-status',
            {'user_ids': [target_user.id], 'is_active': 'tru'},
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        target_user.refresh_from_db()
        self.assertTrue(target_user.is_active)

    def test_reset_password_without_new_password_should_return_generated_password(self):
        """管理员不提供密码时，后端应生成一次性临时密码供前端展示。"""
        target_user = User.objects.create_user(
            username='reset_password_target',
            password='OldPassword123',
            role='student',
        )

        response = self.client.post(
            f'/api/admin/users/{target_user.id}/reset-password',
            {},
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        generated_password = response.data['data']['new_password']
        self.assertTrue(generated_password)
        target_user.refresh_from_db()
        self.assertTrue(target_user.check_password(generated_password))

    def test_reset_password_should_reject_weak_new_password(self):
        """管理员显式重置密码时也应复用统一密码策略。"""
        target_user = User.objects.create_user(
            username='reset_password_weak_target',
            password='OldPassword123',
            role='student',
        )

        response = self.client.post(
            f'/api/admin/users/{target_user.id}/reset-password',
            {'new_password': 'lowercaseonly'},
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('密码不符合安全策略', response.data['msg'])
        target_user.refresh_from_db()
        self.assertTrue(target_user.check_password('OldPassword123'))


class ActivationCodeAPITests(APITestCase):
    """激活码 API 测试。"""

    def setUp(self):
        """创建管理员与学生用户。"""
        self.admin = User.objects.create_superuser(
            username='admin',
            password='AdminPassword123',
            role='admin'
        )
        self.student = User.objects.create_user(
            username='student',
            password='TestPassword123',
            role='student'
        )

    def test_generate_activation_code_as_admin(self):
        """测试管理员生成激活码。"""
        self.client.force_authenticate(user=self.admin)

        response = self.client.post('/api/admin/activation-codes/generate', {
            'code_type': 'teacher',
            'count': 3
        })
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(len(response.data['data']['codes']), 3)
        self.assertIn('id', response.data['data']['codes'][0])

    def test_generate_activation_code_as_student(self):
        """测试学生无法生成激活码。"""
        self.client.force_authenticate(user=self.student)

        response = self.client.post('/api/admin/activation-codes/generate', {
            'code_type': 'teacher',
            'count': 1
        })
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_list_activation_codes(self):
        """测试获取激活码列表。"""
        self.client.force_authenticate(user=self.admin)

        for _ in range(5):
            ActivationCode.objects.create(
                code=ActivationCode.generate_code(),
                code_type='teacher',
                created_by=self.admin
            )

        response = self.client.get('/api/admin/activation-codes')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['data']['total'], 5)

    def test_list_activation_codes_should_filter_expired_codes(self):
        """已过期筛选应由后端真实过滤。"""
        self.client.force_authenticate(user=self.admin)
        expired_code = ActivationCode.objects.create(
            code='EXPIRED1',
            code_type='teacher',
            created_by=self.admin,
            expires_at=timezone.now() - timedelta(days=1),
        )
        ActivationCode.objects.create(
            code='ACTIVE01',
            code_type='teacher',
            created_by=self.admin,
            expires_at=timezone.now() + timedelta(days=1),
        )
        ActivationCode.objects.create(
            code='USED0001',
            code_type='teacher',
            created_by=self.admin,
            is_used=True,
            expires_at=timezone.now() - timedelta(days=1),
        )

        response = self.client.get('/api/admin/activation-codes', {'expired': 'true'})

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        codes = response.data['data']['codes']
        self.assertEqual(response.data['data']['total'], 1)
        self.assertEqual(codes[0]['id'], expired_code.id)

    def test_export_activation_codes_should_respect_status_filters(self):
        """激活码导出应复用当前状态筛选。"""
        self.client.force_authenticate(user=self.admin)
        ActivationCode.objects.create(
            code='EXPORTEX',
            code_type='teacher',
            created_by=self.admin,
            expires_at=timezone.now() - timedelta(days=1),
        )
        ActivationCode.objects.create(
            code='EXPORTOK',
            code_type='teacher',
            created_by=self.admin,
            expires_at=timezone.now() + timedelta(days=1),
        )

        response = self.client.get('/api/admin/activation-codes/export', {'expired': 'true'})

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        content = response.content.decode('utf-8-sig')
        self.assertIn('EXPORTEX', content)
        self.assertNotIn('EXPORTOK', content)

    def test_export_activation_codes_should_neutralize_csv_formula_prefixes(self):
        """激活码导出应中和备注中的 CSV 公式前缀。"""
        self.client.force_authenticate(user=self.admin)
        ActivationCode.objects.create(
            code='SAFECSV1',
            code_type='teacher',
            created_by=self.admin,
            remark='@SUM(A1:A2)',
        )

        response = self.client.get('/api/admin/activation-codes/export')

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        content = response.content.decode('utf-8-sig')
        self.assertIn("'@SUM(A1:A2)", content)
