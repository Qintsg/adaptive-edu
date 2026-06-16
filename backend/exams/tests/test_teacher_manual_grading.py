#!/user/bin/env python
# -*- coding: UTF-8 -*-
'''
教师端作业人工批改接口测试
@Project : adaptive-edu
@File : test_teacher_manual_grading.py
@Author : Qintsg
@Date : 2026-06-16
'''

from typing import cast

from django.utils import timezone
from rest_framework.response import Response
from rest_framework.test import APIClient, APITestCase

from assessments.models import Question
from courses.models import Course
from exams.models import Exam, ExamQuestion, ExamSubmission
from users.models import User


def _api_client(test_case: APITestCase) -> APIClient:
    """
    获取带类型信息的 DRF 测试客户端。

    :param test_case: 当前 API 测试用例。
    :returns: DRF APIClient。
    """
    return cast(APIClient, test_case.client)


def _model_id(instance: Exam | Question | User) -> int:
    """
    读取测试模型主键。

    :param instance: 已保存的模型实例。
    :returns: 模型主键。
    :raises AssertionError: 测试对象缺少主键时抛出。
    """
    model_id = getattr(instance, 'id', None) or getattr(instance, 'pk', None)
    if model_id is None:
        raise AssertionError('测试对象缺少主键')
    return int(model_id)


class TeacherExamManualGradingTests(APITestCase):
    """教师端人工批改单题接口测试。"""

    def setUp(self) -> None:
        """
        构造教师人工批改所需的作业提交上下文。

        :returns: None。
        """
        self.teacher = User.objects.create_user(
            username='manual_grade_teacher',
            password='pass123456',
            role='teacher',
        )
        self.student = User.objects.create_user(
            username='manual_grade_student',
            password='pass123456',
            role='student',
        )
        self.course = Course.objects.create(
            name='人工批改课程',
            created_by=self.teacher,
        )
        self.question = Question.objects.create(
            course=self.course,
            content='请解释 MapReduce 的 Shuffle 过程',
            question_type='short_answer',
            answer={'answer': '按 key 分区、排序并传输到 reducer'},
            score=10,
            is_visible=True,
            created_by=self.teacher,
        )
        self.exam = Exam.objects.create(
            course=self.course,
            title='人工批改作业',
            exam_type='chapter',
            status='published',
            pass_score=6,
            total_score=10,
            created_by=self.teacher,
        )
        ExamQuestion.objects.create(
            exam=self.exam,
            question=self.question,
            score=10,
            order=0,
        )
        self.submission = ExamSubmission.objects.create(
            exam=self.exam,
            user=self.student,
            answers={str(_model_id(self.question)): '把相同 key 的数据整理到一起'},
            score=0,
            is_passed=False,
            graded_at=timezone.now(),
        )
        _api_client(self).force_authenticate(user=self.teacher)

    def test_teacher_can_grade_subjective_question(self) -> None:
        """
        教师批改单题后应写回单题分、评语和提交总分。

        :returns: None。
        """
        response = cast(Response, _api_client(self).post(
            f'/api/teacher/exams/{_model_id(self.exam)}/students/{_model_id(self.student)}/grade',
            {
                'question_id': _model_id(self.question),
                'score': 8,
                'feedback': '说明了核心过程，缺少排序细节。',
            },
            format='json',
        ))

        self.assertEqual(response.status_code, 200)
        self.submission.refresh_from_db()
        self.assertEqual(float(self.submission.score), 8.0)
        self.assertTrue(self.submission.is_passed)
        question_payload = response.data['data']['questions'][0]
        self.assertEqual(question_payload['manual_score'], 8.0)
        self.assertEqual(question_payload['manual_feedback'], '说明了核心过程，缺少排序细节。')
        self.assertFalse(question_payload['needs_manual_review'])

    def test_teacher_grade_should_reject_score_over_question_score(self) -> None:
        """
        人工分不能超过题目分值。

        :returns: None。
        """
        response = cast(Response, _api_client(self).post(
            f'/api/teacher/exams/{_model_id(self.exam)}/students/{_model_id(self.student)}/grade',
            {
                'question_id': _model_id(self.question),
                'score': 12,
            },
            format='json',
        ))

        self.assertEqual(response.status_code, 400)
