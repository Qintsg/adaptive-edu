#!/user/bin/env python
# -*- coding: UTF-8 -*-
'''
学生课程列表与切课接口回归测试。
@Project : adaptive-edu
@File : test_student_courses.py
@Author : Qintsg
@Date : 2026-06-13
'''

from __future__ import annotations

from rest_framework.test import APITestCase

from courses.models import Class, Course, Enrollment
from knowledge.models import KnowledgePoint, Resource
from learning.models import LearningPath, PathNode
from users.models import User, UserCourseContext


class StudentCourseListTests(APITestCase):
    """验证学生选课页依赖的课程列表契约。"""

    def setUp(self) -> None:
        """
        构造同一学生加入两个班级且共享同一课程的场景。
        :return: None。
        """

        self.teacher = User.objects.create_user(
            username="course_teacher",
            password="Test123456",
            role="teacher",
            real_name="课程教师",
        )
        self.student = User.objects.create_user(
            username="course_student",
            password="Test123456",
            role="student",
        )
        self.course = Course.objects.create(
            name="课程选择测试",
            term="2026春",
            created_by=self.teacher,
        )
        self.class_one = Class.objects.create(
            name="一班",
            teacher=self.teacher,
            semester="2026春",
            course=self.course,
        )
        self.class_two = Class.objects.create(
            name="二班",
            teacher=self.teacher,
            semester="2026春",
            course=self.course,
        )
        Enrollment.objects.create(user=self.student, class_obj=self.class_one)
        Enrollment.objects.create(user=self.student, class_obj=self.class_two)

        point_one = KnowledgePoint.objects.create(
            course=self.course,
            name="发布知识点",
            is_published=True,
        )
        KnowledgePoint.objects.create(
            course=self.course,
            name="未发布知识点",
            is_published=False,
        )
        Resource.objects.create(
            course=self.course,
            title="可见资源",
            resource_type="video",
            is_visible=True,
        )
        Resource.objects.create(
            course=self.course,
            title="隐藏资源",
            resource_type="document",
            is_visible=False,
        )
        path = LearningPath.objects.create(user=self.student, course=self.course)
        PathNode.objects.create(
            path=path,
            title="已完成节点",
            knowledge_point=point_one,
            status="completed",
            order_index=1,
        )
        PathNode.objects.create(
            path=path,
            title="进行中节点",
            knowledge_point=point_one,
            status="active",
            order_index=2,
        )
        UserCourseContext.objects.create(
            user=self.student,
            current_course=self.course,
            current_class=self.class_two,
        )
        self.client.force_authenticate(user=self.student)

    def test_course_list_should_include_stats_and_current_class(self) -> None:
        """
        课程列表应返回卡片统计字段和当前班级上下文。
        :return: None。
        """

        response = self.client.get("/api/courses")

        self.assertEqual(response.status_code, 200)
        payload = response.data["data"]
        self.assertEqual(payload["current_course_id"], self.course.id)
        self.assertEqual(payload["current_class_id"], self.class_two.id)
        self.assertEqual(len(payload["courses"]), 2)
        course_item = payload["courses"][0]
        self.assertEqual(course_item["term"], "2026春")
        self.assertEqual(course_item["teacher_name"], "课程教师")
        self.assertEqual(course_item["knowledge_count"], 1)
        self.assertEqual(course_item["resource_count"], 1)
        self.assertEqual(course_item["total_nodes"], 2)
        self.assertEqual(course_item["completed_nodes"], 1)
        self.assertEqual(course_item["progress_rate"], 0.5)

    def test_select_course_should_respect_class_id_when_course_repeats(self) -> None:
        """
        同一课程出现在多个班级时，切课接口应按 class_id 保存上下文。
        :return: None。
        """

        response = self.client.post(
            "/api/courses/select",
            {"course_id": self.course.id, "class_id": self.class_one.id},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        payload = response.data["data"]
        self.assertEqual(payload["course_id"], self.course.id)
        self.assertEqual(payload["class_id"], self.class_one.id)
        context = UserCourseContext.objects.get(user=self.student)
        self.assertEqual(context.current_class_id, self.class_one.id)
