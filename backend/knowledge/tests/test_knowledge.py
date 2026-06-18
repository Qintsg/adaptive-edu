"""Neo4j-backed knowledge map regression tests."""

from unittest.mock import patch

from rest_framework.test import APITestCase

from assessments.models import AnswerHistory, Question
from common.neo4j.service import Neo4jUnavailableError
from courses.models import Course
from knowledge.models import KnowledgePoint, Resource
from knowledge.services.graph_cache import invalidate_course_knowledge_map_cache
from users.models import User


class KnowledgeMapNeo4jContractTests(APITestCase):
    """Ensure student knowledge-map endpoints depend on Neo4j without PostgreSQL fallback."""

    def setUp(self):
        """Create a published course context for knowledge-map API requests."""
        self.student = User.objects.create_user(
            username='graph_student',
            password='Test123456',
            role='student',
        )
        self.teacher = User.objects.create_user(
            username='graph_teacher',
            password='Test123456',
            role='teacher',
        )
        self.course = Course.objects.create(
            name='知识图谱课程',
            created_by=self.teacher,
        )
        self.point = KnowledgePoint.objects.create(
            course=self.course,
            name='图谱知识点',
            is_published=True,
        )
        invalidate_course_knowledge_map_cache(self.course.id)
        self.client.force_authenticate(user=self.student)

    @patch(
        'knowledge.services.graph_cache.neo4j_service.get_knowledge_map',
        side_effect=Neo4jUnavailableError('neo4j down'),
    )
    def test_knowledge_map_should_return_error_when_neo4j_unavailable(self, _mock_get_map):
        """Neo4j 不可用时应直接返回错误，不能用事务库数据补图。"""
        response = self.client.get(f'/api/student/knowledge-map?course_id={self.course.id}')
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.data['error']['type'], 'NEO4J_UNAVAILABLE')

    @patch('knowledge.services.graph_cache.neo4j_service.get_knowledge_map')
    def test_knowledge_map_should_not_fallback_when_neo4j_graph_empty(self, mock_get_map):
        """Neo4j 可用但课程图谱为空时返回空 Neo4j 图，不用事务库数据补图。"""
        mock_get_map.return_value = {'nodes': [], 'edges': [], 'source': 'neo4j'}

        response = self.client.get(f'/api/student/knowledge-map?course_id={self.course.id}')

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['data']['stats']['data_source'], 'neo4j')
        self.assertEqual(response.data['data']['stats']['node_count'], 0)

    @patch('knowledge.services.graph_cache.neo4j_service.get_knowledge_map')
    def test_knowledge_map_should_mark_data_source_as_neo4j(self, mock_get_map):
        """Successful payloads should explicitly identify Neo4j as the data source."""
        mock_get_map.return_value = {
            'nodes': [
                {
                    'point_id': self.point.id,
                    'point_name': self.point.name,
                    'chapter': '',
                    'type': 'knowledge',
                    'level': 1,
                    'description': '',
                    'tags': '',
                    'cognitive_dimension': '',
                    'category': '',
                    'teaching_goal': '',
                }
            ],
            'edges': [
                {
                    'source': self.point.id,
                    'target': self.point.id,
                    'relation_type': 'related',
                }
            ],
        }

        response = self.client.get(f'/api/student/knowledge-map?course_id={self.course.id}')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['data']['stats']['data_source'], 'neo4j')

    @patch('knowledge.services.graph_cache.neo4j_service.verify_live_connection')
    @patch('knowledge.services.graph_cache.neo4j_service.get_knowledge_map')
    def test_knowledge_map_should_cache_neo4j_structure(self, mock_get_map, mock_verify):
        """同一课程图谱结构二次读取应命中缓存，掌握度仍由接口层实时叠加。"""
        mock_get_map.return_value = {
            'nodes': [
                {
                    'point_id': self.point.id,
                    'point_name': self.point.name,
                    'chapter': '',
                    'type': 'knowledge',
                    'level': 1,
                    'description': '',
                    'tags': '',
                    'cognitive_dimension': '',
                    'category': '',
                    'teaching_goal': '',
                }
            ],
            'edges': [],
            'source': 'neo4j',
        }

        first_response = self.client.get(f'/api/student/knowledge-map?course_id={self.course.id}')
        second_response = self.client.get(f'/api/student/knowledge-map?course_id={self.course.id}')

        self.assertEqual(first_response.status_code, 200)
        self.assertEqual(second_response.status_code, 200)
        self.assertEqual(mock_get_map.call_count, 1)
        mock_verify.assert_called_once_with('knowledge_map_cache_hit')

    @patch('knowledge.services.graph_cache.neo4j_service.verify_live_connection')
    @patch('knowledge.services.graph_cache.neo4j_service.get_knowledge_map')
    def test_knowledge_map_cache_hit_should_still_fail_when_neo4j_unavailable(
        self,
        mock_get_map,
        mock_verify,
    ):
        """缓存命中时若 Neo4j 实时校验失败，不能把缓存当作图谱降级结果返回。"""
        mock_get_map.return_value = {
            'nodes': [
                {
                    'point_id': self.point.id,
                    'point_name': self.point.name,
                    'chapter': '',
                    'type': 'knowledge',
                    'level': 1,
                    'description': '',
                    'tags': '',
                    'cognitive_dimension': '',
                    'category': '',
                    'teaching_goal': '',
                }
            ],
            'edges': [],
            'source': 'neo4j',
        }

        first_response = self.client.get(f'/api/student/knowledge-map?course_id={self.course.id}')
        mock_verify.side_effect = Neo4jUnavailableError('neo4j down')
        second_response = self.client.get(f'/api/student/knowledge-map?course_id={self.course.id}')

        self.assertEqual(first_response.status_code, 200)
        self.assertEqual(second_response.status_code, 503)
        self.assertEqual(second_response.data['error']['type'], 'NEO4J_UNAVAILABLE')
        self.assertEqual(mock_get_map.call_count, 1)

    @patch('knowledge.api.map.student_learning_rag.build_point_support_payload')
    @patch('knowledge.api.map.neo4j_service.get_knowledge_point_neo4j')
    def test_point_detail_should_skip_graphrag_by_default(self, mock_get_point, mock_graph_rag):
        """知识点详情默认或显式关闭 GraphRAG 时不应构造证据摘要。"""
        mock_get_point.return_value = {'prerequisites': [], 'postrequisites': []}
        for suffix in ['', '&include_graph_rag=false']:
            response = self.client.get(
                f'/api/student/knowledge-points/{self.point.id}'
                f'?course_id={self.course.id}{suffix}'
            )

            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.data['data']['graph_rag_summary'], '')
            self.assertEqual(response.data['data']['graph_rag_sources'], [])
            self.assertEqual(response.data['data']['graph_rag_mode'], 'graph_rag_skipped')
            self.assertEqual(response.data['data']['data_source'], 'neo4j')
        mock_graph_rag.assert_not_called()

    @patch('knowledge.api.map.student_learning_rag.build_point_support_payload')
    @patch('knowledge.api.map.neo4j_service.get_knowledge_point_neo4j')
    def test_point_detail_should_include_graphrag_when_explicitly_enabled(self, mock_get_point, mock_graph_rag):
        """显式开启时知识点详情应构造 GraphRAG 证据。"""
        mock_get_point.return_value = {'prerequisites': [], 'postrequisites': []}
        mock_graph_rag.return_value = {
            'summary': '图谱证据摘要',
            'sources': [{'title': '课程证据'}],
            'mode': 'graph_rag',
        }

        response = self.client.get(
            f'/api/student/knowledge-points/{self.point.id}'
            f'?course_id={self.course.id}&include_graph_rag=true'
        )

        self.assertEqual(response.status_code, 200)
        mock_graph_rag.assert_called_once()
        self.assertEqual(response.data['data']['graph_rag_summary'], '图谱证据摘要')
        self.assertEqual(response.data['data']['graph_rag_mode'], 'graph_rag')

    @patch(
        'knowledge.api.map.student_learning_rag.build_point_support_payload',
        side_effect=Neo4jUnavailableError('graph rag down'),
    )
    @patch('knowledge.api.map.neo4j_service.get_knowledge_point_neo4j')
    def test_point_detail_should_return_error_when_graphrag_neo4j_unavailable(self, mock_get_point, _mock_graph_rag):
        """显式 GraphRAG 支撑失败时应直接返回 Neo4j 503，而不是成功响应空摘要。"""
        mock_get_point.return_value = {'prerequisites': [], 'postrequisites': []}

        response = self.client.get(
            f'/api/student/knowledge-points/{self.point.id}'
            f'?course_id={self.course.id}&include_graph_rag=true'
        )

        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.data['error']['type'], 'NEO4J_UNAVAILABLE')

    @patch(
        'knowledge.api.map.student_learning_rag.build_point_support_payload',
        side_effect=RuntimeError('qdrant broken'),
    )
    @patch('knowledge.api.map.neo4j_service.get_knowledge_point_neo4j')
    def test_point_detail_should_return_error_when_graphrag_runtime_fails(self, mock_get_point, _mock_graph_rag):
        """显式 GraphRAG 支撑运行时失败也应直接返回 503。"""
        mock_get_point.return_value = {'prerequisites': [], 'postrequisites': []}

        response = self.client.get(
            f'/api/student/knowledge-points/{self.point.id}'
            f'?course_id={self.course.id}&include_graph_rag=true'
        )

        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.data['error']['type'], 'NEO4J_UNAVAILABLE')

    @patch(
        'knowledge.api.map.neo4j_service.get_knowledge_point_neo4j',
        side_effect=Neo4jUnavailableError('neo4j down'),
    )
    def test_point_detail_should_return_error_when_neo4j_unavailable(self, _mock_get_point):
        """知识点详情关系读取依赖 Neo4j，不可用时不用事务库关系补图。"""
        response = self.client.get(
            f'/api/student/knowledge-points/{self.point.id}?course_id={self.course.id}'
        )

        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.data['error']['type'], 'NEO4J_UNAVAILABLE')

    @patch('knowledge.api.map.neo4j_service.get_knowledge_point_neo4j')
    def test_point_detail_should_include_drawer_evidence_fields(self, mock_get_point):
        """知识点详情应返回学生抽屉所需的资源、题目和最近练习摘要。"""
        mock_get_point.return_value = {'prerequisites': [], 'postrequisites': []}
        resource = Resource.objects.create(
            course=self.course,
            title='图谱讲义',
            resource_type='document',
            url='https://example.test/graph.pdf',
            uploaded_by=self.teacher,
        )
        resource.knowledge_points.add(self.point)
        hidden_resource = Resource.objects.create(
            course=self.course,
            title='隐藏讲义',
            resource_type='document',
            url='https://example.test/hidden.pdf',
            is_visible=False,
            uploaded_by=self.teacher,
        )
        hidden_resource.knowledge_points.add(self.point)
        question = Question.objects.create(
            course=self.course,
            content='图谱知识点题目',
            question_type='single_choice',
            options=[{'label': 'A', 'content': '选项'}],
            answer={'answer': 'A'},
            created_by=self.teacher,
        )
        question.knowledge_points.add(self.point)
        AnswerHistory.objects.create(
            user=self.student,
            course=self.course,
            question=question,
            knowledge_point=self.point,
            student_answer={'answer': 'B'},
            correct_answer={'answer': 'A'},
            is_correct=False,
            score=0,
            source='practice',
        )

        response = self.client.get(
            f'/api/student/knowledge-points/{self.point.id}?course_id={self.course.id}'
        )

        self.assertEqual(response.status_code, 200)
        detail = response.data['data']
        self.assertEqual(detail['resource_count'], 1)
        self.assertEqual(detail['question_count'], 1)
        self.assertEqual(detail['resources'][0]['title'], '图谱讲义')
        self.assertEqual(detail['resources'][0]['url'], 'https://example.test/graph.pdf')
        self.assertEqual(detail['recent_practice']['question_id'], question.id)
        self.assertFalse(detail['recent_practice']['is_correct'])
