#!/user/bin/env python
# -*- coding: UTF-8 -*-
'''
教师端题库导入与质量信息接口回归测试。
@Project : adaptive-edu
@File : test_teacher_question_import.py
@Author : Qintsg
@Date : 2026-06-16 00:00
'''

from __future__ import annotations

from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APITestCase

from assessments.models import AnswerHistory, Question
from common.neo4j.service import Neo4jUnavailableError
from courses.models import Course
from exams.models import Exam, ExamQuestion
from knowledge.models import KnowledgePoint
from users.models import User


class TeacherQuestionImportTests(APITestCase):
    """验证教师端题库导入预览、确认和统计字段。"""

    def setUp(self) -> None:
        """构造教师、课程与知识点上下文。"""
        self.teacher = User.objects.create_user(
            username="question_teacher_api",
            password="Test123456",
            role="teacher",
        )
        self.other_teacher = User.objects.create_user(
            username="question_other_teacher",
            password="Test123456",
            role="teacher",
        )
        self.student = User.objects.create_user(
            username="question_student_api",
            password="Test123456",
            role="student",
        )
        self.course = Course.objects.create(
            name="题库导入课程",
            created_by=self.teacher,
        )
        self.other_course = Course.objects.create(
            name="不可管理题库课程",
            created_by=self.other_teacher,
        )
        self.point = KnowledgePoint.objects.create(course=self.course, name="数据类型")
        self.client.force_authenticate(user=self.teacher)

    def build_csv_upload(self, content: str, filename: str = "questions.csv") -> SimpleUploadedFile:
        """
        构造 CSV 上传文件。

        :param content: CSV 文本。
        :param filename: 文件名。
        :return: 上传文件对象。
        """
        return SimpleUploadedFile(
            filename,
            content.encode("utf-8-sig"),
            content_type="text/csv",
        )

    def test_import_should_preview_without_persisting(self) -> None:
        """未确认时仅返回预览，不写入数据库。"""
        response = self.client.post(
            "/api/teacher/questions/import",
            {
                "course_id": self.course.id,
                "file": self.build_csv_upload(
                    "\n".join([
                        "question_type,content,option_a,option_b,correct_answer,analysis,difficulty,score,knowledge_point_name",
                        "single_choice,Python 基本类型是?,int,str,A,解析,easy,2,数据类型",
                    ])
                ),
            },
            format="multipart",
        )

        self.assertEqual(response.status_code, 200)
        payload = response.data["data"]
        self.assertTrue(payload["confirm_required"])
        self.assertEqual(payload["preview"]["valid_count"], 1)
        self.assertEqual(payload["preview"]["row_errors"], [])
        self.assertEqual(Question.objects.filter(course=self.course).count(), 0)

    def test_import_should_report_row_errors_and_block_confirmation(self) -> None:
        """导入文件存在无效行时应逐行反馈并拒绝确认入库。"""
        csv_text = "\n".join([
            "question_type,content,option_a,correct_answer,difficulty,score,knowledge_point_name",
            "single_choice,,A,A,easy,1,数据类型",
            "single_choice,选项不足,A,A,easy,1,未知知识点",
        ])
        preview_response = self.client.post(
            "/api/teacher/questions/import",
            {"course_id": self.course.id, "file": self.build_csv_upload(csv_text)},
            format="multipart",
        )

        self.assertEqual(preview_response.status_code, 200)
        errors = preview_response.data["data"]["preview"]["row_errors"]
        self.assertGreaterEqual(len(errors), 2)
        self.assertEqual(errors[0]["row_no"], 1)
        self.assertFalse(preview_response.data["data"]["preview"]["can_confirm"])

        confirm_response = self.client.post(
            "/api/teacher/questions/import",
            {
                "course_id": self.course.id,
                "confirm": "true",
                "file": self.build_csv_upload(csv_text),
            },
            format="multipart",
        )

        self.assertEqual(confirm_response.status_code, 400)
        self.assertFalse(Question.objects.filter(course=self.course).exists())

    @patch("knowledge.api.teacher.question.refresh_course_rag_index")
    def test_import_should_persist_after_confirmation_and_skip_duplicates(
        self,
        mock_refresh_rag,
    ) -> None:
        """确认导入后应创建新题并跳过重复题干。"""
        Question.objects.create(
            course=self.course,
            content="已存在题目",
            question_type="single_choice",
            options=[{"label": "A", "content": "A"}, {"label": "B", "content": "B"}],
            answer={"answer": "A"},
            created_by=self.teacher,
        )
        csv_text = "\n".join([
            "question_type,content,option_a,option_b,correct_answer,analysis,difficulty,score,knowledge_point_name",
            "single_choice,已存在题目,A,B,A,重复解析,easy,1,数据类型",
            "true_false,Python 是动态类型语言,正确,错误,A,判断解析,easy,1,数据类型",
        ])

        response = self.client.post(
            "/api/teacher/questions/import",
            {
                "course_id": self.course.id,
                "confirm": "true",
                "file": self.build_csv_upload(csv_text),
            },
            format="multipart",
        )

        self.assertEqual(response.status_code, 200)
        payload = response.data["data"]
        self.assertFalse(payload["confirm_required"])
        self.assertEqual(payload["created_count"], 1)
        self.assertEqual(payload["skipped_duplicates"], 1)
        created_question = Question.objects.get(course=self.course, content="Python 是动态类型语言")
        self.assertTrue(created_question.knowledge_points.filter(id=self.point.id).exists())
        mock_refresh_rag.assert_called_once_with(self.course.id)

    @patch(
        "knowledge.api.teacher.question.refresh_course_rag_index",
        side_effect=Neo4jUnavailableError("neo4j down"),
    )
    def test_import_should_return_503_and_rollback_when_neo4j_unavailable(
        self,
        _mock_refresh_rag,
    ) -> None:
        """确认导入后刷新图谱失败时应返回 503 且不保留新题。"""
        csv_text = "\n".join([
            "question_type,content,option_a,option_b,correct_answer,analysis,difficulty,score,knowledge_point_name",
            "true_false,Neo4j 不可用导入题,正确,错误,A,解析,easy,1,数据类型",
        ])

        response = self.client.post(
            "/api/teacher/questions/import",
            {
                "course_id": self.course.id,
                "confirm": "true",
                "file": self.build_csv_upload(csv_text),
            },
            format="multipart",
        )

        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.data["error"]["type"], "NEO4J_UNAVAILABLE")
        self.assertFalse(Question.objects.filter(course=self.course, content="Neo4j 不可用导入题").exists())

    def test_list_should_include_full_content_and_quality_metrics(self) -> None:
        """题目列表应返回全文和组卷/正确率统计。"""
        question = Question.objects.create(
            course=self.course,
            content="这是一段超过一百字的题干" * 10,
            question_type="single_choice",
            options=[{"label": "A", "content": "A"}, {"label": "B", "content": "B"}],
            answer={"answer": "A"},
            created_by=self.teacher,
        )
        question.knowledge_points.add(self.point)
        exam = Exam.objects.create(course=self.course, title="统计考试", created_by=self.teacher)
        ExamQuestion.objects.create(exam=exam, question=question, score=1, order=1)
        AnswerHistory.objects.create(
            user=self.student,
            course=self.course,
            question=question,
            knowledge_point=self.point,
            student_answer={"answer": "A"},
            correct_answer={"answer": "A"},
            is_correct=True,
            score=1,
        )

        response = self.client.get(
            "/api/teacher/questions",
            {"course_id": self.course.id, "difficulty": "medium", "point_id": self.point.id},
        )

        self.assertEqual(response.status_code, 200)
        item = response.data["data"]["questions"][0]
        self.assertNotEqual(item["content"], item["content_full"])
        self.assertEqual(item["exam_count"], 1)
        self.assertEqual(item["attempt_count"], 1)
        self.assertEqual(item["accuracy_rate"], 100.0)

    def test_question_read_endpoints_should_reject_unmanageable_course(self) -> None:
        """教师不能读取或导出非自己可管理课程下的题库答案。"""
        question = Question.objects.create(
            course=self.other_course,
            content="不可读取题目",
            question_type="short_answer",
            answer={"answer": "敏感答案"},
            analysis="敏感解析",
            created_by=self.other_teacher,
        )

        list_response = self.client.get(
            "/api/teacher/questions",
            {"course_id": self.other_course.id},
        )
        detail_response = self.client.get(f"/api/teacher/questions/{question.id}")
        export_response = self.client.get(
            "/api/teacher/questions/export",
            {"course_id": self.other_course.id},
        )

        self.assertEqual(list_response.status_code, 403)
        self.assertEqual(detail_response.status_code, 403)
        self.assertEqual(export_response.status_code, 403)

    @patch(
        "knowledge.api.teacher.question.refresh_course_rag_index",
        side_effect=Neo4jUnavailableError("neo4j down"),
    )
    @patch("knowledge.api.teacher.helpers.clear_course_rag_runtime_artifacts")
    @patch("knowledge.api.teacher.helpers.neo4j_service.sync_knowledge_graph")
    def test_question_detail_update_should_return_503_and_rollback_when_refresh_fails(
        self,
        mock_sync_graph,
        mock_clear_artifacts,
        _mock_refresh_rag,
    ) -> None:
        """题目详情更新刷新 GraphRAG 失败时应回滚并补偿外部图谱状态。"""
        question = Question.objects.create(
            course=self.course,
            content="原始题干",
            question_type="single_choice",
            options=[{"label": "A", "content": "A"}, {"label": "B", "content": "B"}],
            answer={"answer": "A"},
            created_by=self.teacher,
        )

        response = self.client.put(
            f"/api/teacher/questions/{question.id}",
            {
                "content": "失败后不应保留的新题干",
                "question_type": "single_choice",
                "options": [{"label": "A", "content": "A"}, {"label": "B", "content": "B"}],
                "answer": "A",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.data["error"]["type"], "NEO4J_UNAVAILABLE")
        question.refresh_from_db()
        self.assertEqual(question.content, "原始题干")
        mock_sync_graph.assert_called_once_with(self.course.id)
        mock_clear_artifacts.assert_called_once_with(self.course.id)

    @patch("knowledge.api.teacher.question.refresh_course_rag_index")
    def test_import_should_allow_unmatched_knowledge_point_warning(
        self,
        mock_refresh_rag,
    ) -> None:
        """未知知识点应作为预警返回，不阻塞有效题目确认入库。"""
        csv_text = "\n".join([
            "question_type,content,option_a,option_b,correct_answer,difficulty,score,knowledge_point_name",
            "single_choice,带未知知识点题目,A,B,A,easy,1,未知知识点",
        ])

        preview_response = self.client.post(
            "/api/teacher/questions/import",
            {"course_id": self.course.id, "file": self.build_csv_upload(csv_text)},
            format="multipart",
        )
        confirm_response = self.client.post(
            "/api/teacher/questions/import",
            {
                "course_id": self.course.id,
                "confirm": "true",
                "file": self.build_csv_upload(csv_text),
            },
            format="multipart",
        )

        preview = preview_response.data["data"]["preview"]
        self.assertEqual(preview_response.status_code, 200)
        self.assertTrue(preview["can_confirm"])
        self.assertEqual(preview["row_errors"], [])
        self.assertEqual(preview["warning_count"], 1)
        self.assertEqual(preview["preview_rows"][0]["unmatched_knowledge_points"], ["未知知识点"])
        self.assertEqual(confirm_response.status_code, 200)
        payload = confirm_response.data["data"]
        self.assertEqual(payload["created_count"], 1)
        self.assertEqual(payload["unmatched_knowledge_points"], ["未知知识点"])
        mock_refresh_rag.assert_called_once_with(self.course.id)

    def test_import_should_reject_unmanageable_course(self) -> None:
        """教师不能向非自己可管理课程导入题目。"""
        response = self.client.post(
            "/api/teacher/questions/import",
            {
                "course_id": self.other_course.id,
                "file": self.build_csv_upload(
                    "question_type,content,correct_answer\nshort_answer,不可写题目,答案"
                ),
            },
            format="multipart",
        )

        self.assertEqual(response.status_code, 403)
        self.assertFalse(Question.objects.filter(course=self.other_course).exists())

    def test_delete_should_reject_unmanageable_course(self) -> None:
        """教师不能删除非自己可管理课程下的题目。"""
        question = Question.objects.create(
            course=self.other_course,
            content="不可删除题目",
            question_type="short_answer",
            answer={"answer": "答案"},
            created_by=self.other_teacher,
        )

        response = self.client.delete(f"/api/teacher/questions/{question.id}/delete")

        self.assertEqual(response.status_code, 403)
        self.assertTrue(Question.objects.filter(id=question.id).exists())
