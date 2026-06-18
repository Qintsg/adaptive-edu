#!/user/bin/env python
# -*- coding: UTF-8 -*-
'''
学生仪表盘聚合接口回归测试。
@Project : adaptive-edu
@File : test_dashboard.py
@Author : Qintsg
@Date : 2026-06-13
'''

from __future__ import annotations

from django.utils import timezone
from rest_framework.test import APITestCase

from ai_services.models import AgentRun
from assessments.models import AbilityScore, AssessmentStatus
from courses.models import Class, ClassCourse, Course, Enrollment
from exams.models import Exam, ExamSubmission, FeedbackReport
from knowledge.models import KnowledgeMastery, KnowledgePoint
from learning.models import LearningPath, NodeProgress, PathNode
from users.models import HabitPreference, User


class StudentDashboardOverviewTests(APITestCase):
    """验证学生 Dashboard 聚合接口的行动导向字段。"""

    def setUp(self) -> None:
        """
        构造学生首页需要的课程、路径、作业、反馈与 Agent 数据。
        :return: None。
        """

        self.teacher = User.objects.create_user(
            username="dashboard_teacher",
            password="Test123456",
            role="teacher",
        )
        self.student = User.objects.create_user(
            username="dashboard_student",
            password="Test123456",
            role="student",
        )
        self.course = Course.objects.create(
            name="Dashboard测试课程",
            created_by=self.teacher,
        )
        self.class_obj = Class.objects.create(
            name="Dashboard测试班",
            teacher=self.teacher,
            course=self.course,
        )
        ClassCourse.objects.create(
            class_obj=self.class_obj,
            course=self.course,
            published_by=self.teacher,
        )
        Enrollment.objects.create(
            user=self.student,
            class_obj=self.class_obj,
            role="student",
        )
        AbilityScore.objects.create(
            user=self.student,
            course=self.course,
            scores={"逻辑推理": 82},
        )
        HabitPreference.objects.create(user=self.student)
        AssessmentStatus.objects.create(
            user=self.student,
            course=self.course,
            knowledge_done=False,
        )

        self.point_done = KnowledgePoint.objects.create(
            course=self.course,
            name="已掌握知识点",
            chapter="第一章",
            is_published=True,
        )
        self.point_active = KnowledgePoint.objects.create(
            course=self.course,
            name="当前知识点",
            chapter="第二章",
            is_published=True,
        )
        self.point_weak = KnowledgePoint.objects.create(
            course=self.course,
            name="薄弱知识点",
            chapter="第三章",
            is_published=True,
        )
        self.path = LearningPath.objects.create(
            user=self.student,
            course=self.course,
            ai_reason="测试路径",
        )
        self.done_node = PathNode.objects.create(
            path=self.path,
            knowledge_point=self.point_done,
            title="完成节点",
            status="completed",
            estimated_minutes=45,
            order_index=1,
        )
        self.active_node = PathNode.objects.create(
            path=self.path,
            knowledge_point=self.point_active,
            title="当前学习节点",
            status="active",
            estimated_minutes=25,
            order_index=2,
        )
        NodeProgress.objects.create(node=self.done_node, user=self.student)
        KnowledgeMastery.objects.create(
            user=self.student,
            course=self.course,
            knowledge_point=self.point_done,
            mastery_rate=0.9,
        )
        KnowledgeMastery.objects.create(
            user=self.student,
            course=self.course,
            knowledge_point=self.point_active,
            mastery_rate=0.55,
        )
        KnowledgeMastery.objects.create(
            user=self.student,
            course=self.course,
            knowledge_point=self.point_weak,
            mastery_rate=0.25,
        )

        self.exam = Exam.objects.create(
            course=self.course,
            title="待完成章节测验",
            exam_type="chapter",
            status="published",
            duration=30,
            start_time=timezone.now() - timezone.timedelta(hours=1),
            end_time=timezone.now() + timezone.timedelta(days=1),
            created_by=self.teacher,
        )
        self.submitted_exam = Exam.objects.create(
            course=self.course,
            title="已提交练习",
            exam_type="practice",
            status="published",
            created_by=self.teacher,
        )
        ExamSubmission.objects.create(
            exam=self.submitted_exam,
            user=self.student,
            answers={},
            score=80,
        )
        ExamSubmission.objects.create(
            exam=self.exam,
            user=self.student,
            answers={},
            score=None,
            status=ExamSubmission.STATUS_DRAFT,
            draft_saved_at=timezone.now(),
        )
        self.report = FeedbackReport.objects.create(
            user=self.student,
            exam=self.submitted_exam,
            status="completed",
            overview={"summary": "继续巩固图计算"},
            conclusion="最近一次反馈摘要",
        )
        self.agent_run = AgentRun.objects.create(
            user=self.student,
            course=self.course,
            run_type="learning_package",
            status="running",
            input_text="生成学习包",
        )
        self.client.force_authenticate(user=self.student)

    def test_student_dashboard_should_return_action_oriented_overview(self) -> None:
        """
        Dashboard 聚合接口应返回首屏行动卡和兼容旧字段。
        :return: None。
        """

        response = self.client.get(
            f"/api/student/dashboard?course_id={self.course.id}",
        )

        self.assertEqual(response.status_code, 200)
        payload = response.data["data"]
        self.assertEqual(payload["completed_nodes"], 1)
        self.assertEqual(payload["total_nodes"], 2)
        self.assertEqual(payload["study_time"], 45)
        self.assertEqual(payload["mastered_points"], 1)
        self.assertEqual(payload["continue_node"]["node_id"], self.active_node.id)
        self.assertEqual(payload["continue_node"]["task_url"], f"/student/task/{self.active_node.id}")
        self.assertEqual(payload["pending_exams"][0]["exam_id"], self.exam.id)
        self.assertEqual(payload["pending_exams"][0]["type"], "chapter")
        todo_titles = {todo["title"] for todo in payload["todo"]}
        self.assertIn("课程知识测评", todo_titles)
        self.assertIn("待完成章节测验", todo_titles)
        self.assertNotIn("学习能力评测", todo_titles)
        self.assertEqual(payload["weak_points"][0]["point_id"], self.point_weak.id)
        self.assertEqual(len(payload["recent_activity"]), 7)
        self.assertEqual(payload["latest_feedback"]["report_id"], self.report.id)
        self.assertEqual(payload["agent_run"]["run_id"], self.agent_run.id)
