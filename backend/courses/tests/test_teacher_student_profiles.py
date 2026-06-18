#!/user/bin/env python
# -*- coding: UTF-8 -*-
'''
教师端班级学生画像接口回归测试。
@Project : adaptive-edu
@File : test_teacher_student_profiles.py
@Author : Qintsg
@Date : 2026-05-29 00:00
'''

from django.utils import timezone
from rest_framework.test import APITestCase

from assessments.models import AbilityScore, AnswerHistory, Question
from courses.models import Class, ClassCourse, Course, Enrollment
from knowledge.models import KnowledgeMastery, KnowledgePoint
from users.models import User


class TeacherStudentProfileTests(APITestCase):
    """教师端班级学生画像接口测试。"""

    def setUp(self) -> None:
        """
        创建教师、学生、班级和课程上下文。

        :return: None。
        """
        self.teacher = User.objects.create_user(
            username="profile_teacher_api",
            password="Test123456",
            role="teacher",
        )
        self.student = User.objects.create_user(
            username="profile_student_api",
            password="Test123456",
            role="student",
            student_id="S001",
        )
        self.peer_student = User.objects.create_user(
            username="profile_peer_student_api",
            password="Test123456",
            role="student",
            student_id="S002",
        )
        self.course = Course.objects.create(
            name="班级画像课程",
            created_by=self.teacher,
        )
        self.other_course = Course.objects.create(
            name="班级画像其他课程",
            created_by=self.teacher,
        )
        self.class_obj = Class.objects.create(
            name="画像测试班级",
            teacher=self.teacher,
        )
        ClassCourse.objects.create(
            class_obj=self.class_obj,
            course=self.course,
            published_by=self.teacher,
        )
        ClassCourse.objects.create(
            class_obj=self.class_obj,
            course=self.other_course,
            published_by=self.teacher,
        )
        Enrollment.objects.create(
            user=self.student,
            class_obj=self.class_obj,
        )
        Enrollment.objects.create(
            user=self.peer_student,
            class_obj=self.class_obj,
        )
        AbilityScore.objects.create(
            user=self.student,
            course=self.course,
            scores={"逻辑推理": 88},
        )
        AbilityScore.objects.create(
            user=self.student,
            course=self.other_course,
            scores={"逻辑推理": 12},
        )
        self.point = KnowledgePoint.objects.create(
            course=self.course,
            name="画像风险知识点",
            is_published=True,
        )
        self.peer_point = KnowledgePoint.objects.create(
            course=self.course,
            name="画像稳定知识点",
            is_published=True,
        )
        self.other_point = KnowledgePoint.objects.create(
            course=self.other_course,
            name="其他课程知识点",
            is_published=True,
        )
        KnowledgeMastery.objects.create(
            user=self.student,
            course=self.course,
            knowledge_point=self.point,
            mastery_rate=0.35,
        )
        KnowledgeMastery.objects.create(
            user=self.peer_student,
            course=self.course,
            knowledge_point=self.peer_point,
            mastery_rate=0.85,
        )
        KnowledgeMastery.objects.create(
            user=self.student,
            course=self.other_course,
            knowledge_point=self.other_point,
            mastery_rate=0.92,
        )
        self.question = Question.objects.create(
            course=self.course,
            content="画像统计题",
            question_type="single_choice",
            options=[{"value": "A", "label": "A"}],
            answer={"answer": "A"},
            score=1,
            is_visible=True,
            created_by=self.teacher,
        )
        self.question.knowledge_points.add(self.point)
        AnswerHistory.objects.create(
            user=self.student,
            course=self.course,
            question=self.question,
            knowledge_point=self.point,
            student_answer={"answer": "B"},
            correct_answer={"answer": "A"},
            is_correct=False,
            score=0,
            source="practice",
        )
        self.client.force_authenticate(user=self.teacher)

    def test_class_student_profiles_should_use_ability_score_json_field(self) -> None:
        """
        班级画像列表应读取 AbilityScore.scores，不能访问已删除的旧字段。

        :return: None。
        """
        response = self.client.get(
            f"/api/teacher/classes/{self.class_obj.id}/student-profiles"
        )

        self.assertEqual(response.status_code, 200)
        profile = response.data["data"]["profiles"][0]
        self.assertEqual(profile["ability_score"], {"逻辑推理": 88})

    def test_class_student_profiles_should_accept_explicit_course_context(self) -> None:
        """
        多课程班级画像列表应允许显式指定课程上下文。

        :return: None。
        """
        response = self.client.get(
            f"/api/teacher/classes/{self.class_obj.id}/student-profiles",
            {"course_id": self.other_course.id},
        )

        self.assertEqual(response.status_code, 200)
        profile = response.data["data"]["profiles"][0]
        self.assertEqual(profile["ability_score"], {"逻辑推理": 12})

    def test_class_student_profiles_should_include_cross_student_metrics(self) -> None:
        """
        班级画像列表应包含横向比较所需的均值、风险和最近活跃指标。

        :return: None。
        """
        response = self.client.get(
            f"/api/teacher/classes/{self.class_obj.id}/student-profiles",
            {"course_id": self.course.id},
        )

        self.assertEqual(response.status_code, 200)
        payload = response.data["data"]
        self.assertEqual(payload["course"]["course_id"], self.course.id)
        self.assertEqual(payload["class_average_mastery_percent"], 60.0)
        self.assertEqual(len(payload["courses"]), 2)
        profiles_by_user = {
            profile["user_id"]: profile
            for profile in payload["profiles"]
        }
        risky_profile = profiles_by_user[self.student.id]
        stable_profile = profiles_by_user[self.peer_student.id]
        self.assertEqual(risky_profile["average_mastery_percent"], 35.0)
        self.assertEqual(risky_profile["class_average_mastery_percent"], 60.0)
        self.assertEqual(risky_profile["weak_mastery_count"], 1)
        self.assertEqual(risky_profile["answer_total"], 1)
        self.assertEqual(risky_profile["answer_accuracy"], 0.0)
        self.assertIsNotNone(risky_profile["last_active_at"])
        self.assertIn(risky_profile["risk"]["level"], {"medium", "high"})
        self.assertEqual(stable_profile["average_mastery_percent"], 85.0)

    def test_class_student_profiles_should_mark_no_activity_as_high_risk(self) -> None:
        """
        没有课程学习活动的学生应被标记为高风险，供教师优先关注。

        :return: None。
        """
        quiet_student = User.objects.create_user(
            username="profile_quiet_student_api",
            password="Test123456",
            role="student",
        )
        Enrollment.objects.create(
            user=quiet_student,
            class_obj=self.class_obj,
        )

        response = self.client.get(
            f"/api/teacher/classes/{self.class_obj.id}/student-profiles",
            {"course_id": self.course.id},
        )

        self.assertEqual(response.status_code, 200)
        quiet_profile = next(
            profile
            for profile in response.data["data"]["profiles"]
            if profile["user_id"] == quiet_student.id
        )
        self.assertIsNone(quiet_profile["last_active_at"])
        self.assertEqual(quiet_profile["risk"]["level"], "high")
        self.assertIn("暂无课程学习活动", quiet_profile["risk"]["reasons"])

    def test_class_student_profiles_should_only_include_student_role(self) -> None:
        """
        班级画像横向视图不应把助教等非学生班级成员计入风险表。

        :return: None。
        """
        assistant = User.objects.create_user(
            username="profile_assistant_api",
            password="Test123456",
            role="student",
        )
        Enrollment.objects.create(
            user=assistant,
            class_obj=self.class_obj,
            role="assistant",
        )

        response = self.client.get(
            f"/api/teacher/classes/{self.class_obj.id}/student-profiles",
            {"course_id": self.course.id},
        )

        self.assertEqual(response.status_code, 200)
        returned_user_ids = {
            profile["user_id"]
            for profile in response.data["data"]["profiles"]
        }
        self.assertNotIn(assistant.id, returned_user_ids)
