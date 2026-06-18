"""考试模块核心接口与反馈逻辑测试。"""

from datetime import timedelta
from unittest.mock import patch
from typing import cast

from django.test import SimpleTestCase
from django.utils import timezone
from rest_framework.test import APIClient, APITestCase
from rest_framework.response import Response

from application.teacher.contracts import normalize_exam_payload
from users.models import User
from courses.models import Class, ClassCourse, Course, Enrollment
from assessments.models import Question
from exams.models import Exam, ExamQuestion, ExamSubmission, FeedbackReport
from exams.reports.generation_support import (
    build_answer_history_records,
    refresh_kt_analysis,
)
from exams.serializers import ExamCreateSerializer
from common.domain.utils import build_answer_display, decorate_question_options
from knowledge.models import KnowledgeMastery, KnowledgePoint


def _api_client(test_case: APITestCase) -> APIClient:
    """返回带 DRF 类型信息的测试客户端。"""
    return cast(APIClient, test_case.client)


def _model_id(instance: Exam | Question | FeedbackReport | KnowledgePoint) -> int:
    """统一读取测试模型主键。"""
    model_id = getattr(instance, 'id', None) or getattr(instance, 'pk', None)
    if model_id is None:
        raise AssertionError('测试对象缺少主键')
    return int(model_id)


class ExamCreatePayloadContractTests(SimpleTestCase):
    """教师端考试创建载荷兼容性回归测试。"""

    def test_optional_schedule_and_class_fields_should_remain_absent(self):
        """缺省时间和班级字段不应被规整为 None 后触发 DRF 校验错误。"""
        raw_payload = {
            'course_id': 1,
            'title': '缺省时间考试',
            'questions': [1],
        }

        normalized = normalize_exam_payload(raw_payload)
        serializer = ExamCreateSerializer(data=raw_payload)

        self.assertNotIn('start_time', normalized)
        self.assertNotIn('end_time', normalized)
        self.assertNotIn('target_class', normalized)
        self.assertTrue(serializer.is_valid(), serializer.errors)


class ExamPassLogicTests(APITestCase):
    def setUp(self):
        """构造考试通过逻辑所需的基础题目与用户数据。"""
        self.student = User.objects.create_user(
            username='stu1',
            password='pass123456',
            role='student',
        )
        self.teacher = User.objects.create_user(
            username='tea1',
            password='pass123456',
            role='teacher',
        )
        self.course = Course.objects.create(
            name='测试课程',
            created_by=self.teacher,
        )
        self.class_obj = Class.objects.create(
            name='测试班级',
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
        )

        self.question = Question.objects.create(
            course=self.course,
            content='1+1=?',
            question_type='single_choice',
            options=[
                {'label': 'A', 'content': '2'},
                {'label': 'B', 'content': '3'},
            ],
            answer={'answer': 'A'},
            score=10,
            is_visible=True,
            created_by=self.teacher,
        )

    def _create_exam(self, pass_score=60, total_score=100):
        exam = Exam.objects.create(
            course=self.course,
            title='单元测试',
            exam_type='chapter',
            status='published',
            pass_score=pass_score,
            total_score=total_score,
            created_by=self.teacher,
        )
        ExamQuestion.objects.create(
            exam=exam,
            question=self.question,
            score=10,
            order=0,
        )
        return exam

    def test_exam_submit_low_score_should_not_pass(self):
        """低于及格线时必须判定为未通过。"""
        exam = self._create_exam()
        api_client = _api_client(self)
        api_client.force_authenticate(user=self.student)

        resp = cast(Response, api_client.post(
            f'/api/student/exams/{_model_id(exam)}/submit',
            {'answers': {str(_model_id(self.question)): 'B'}},
            format='json',
        ))

        self.assertEqual(resp.status_code, 200)
        self.assertFalse(resp.data['data']['passed'])

        submission = ExamSubmission.objects.get(exam=exam, user=self.student)
        self.assertFalse(submission.is_passed)

    def test_exam_result_should_use_fallback_threshold_when_pass_score_invalid(self):
        """pass_score 无效(<=0)时，结果页应使用兜底阈值，不能恒通过。"""
        exam = self._create_exam(pass_score=0)
        ExamSubmission.objects.create(
            exam=exam,
            user=self.student,
            answers={str(_model_id(self.question)): 'B'},
            score=10,
            is_passed=True,  # 模拟历史错误数据
        )

        api_client = _api_client(self)
        api_client.force_authenticate(user=self.student)
        resp = cast(Response, api_client.get(f'/api/student/exams/{_model_id(exam)}/result'))

        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['data']['pass_score'], 60.0)
        self.assertFalse(resp.data['data']['passed'])

    def test_exam_submit_should_use_question_accuracy_and_normalized_score(self):
        exam = Exam.objects.create(
            course=self.course,
            title='八题测试',
            exam_type='chapter',
            status='published',
            pass_score=60,
            total_score=100,
            created_by=self.teacher,
        )
        question_ids = []
        for index in range(8):
            question = Question.objects.create(
                course=self.course,
                content=f'题目{index + 1}',
                question_type='single_choice',
                options=[
                    {'label': 'A', 'content': '正确'},
                    {'label': 'B', 'content': '错误'},
                ],
                answer={'answer': 'A'},
                score=1,
                is_visible=True,
                created_by=self.teacher,
            )
            question_ids.append(_model_id(question))
            ExamQuestion.objects.create(exam=exam, question=question, score=1, order=index)

        answers = {str(qid): ('A' if index == 0 else 'B') for index, qid in enumerate(question_ids)}

        api_client = _api_client(self)
        api_client.force_authenticate(user=self.student)
        submit_resp = cast(Response, api_client.post(
            f'/api/student/exams/{_model_id(exam)}/submit',
            {'answers': answers},
            format='json',
        ))
        self.assertEqual(submit_resp.status_code, 200)
        self.assertEqual(submit_resp.data['data']['accuracy'], 12.5)
        self.assertEqual(submit_resp.data['data']['score'], 12.5)

        result_resp = cast(Response, api_client.get(f'/api/student/exams/{_model_id(exam)}/result'))
        self.assertEqual(result_resp.status_code, 200)
        self.assertEqual(result_resp.data['data']['accuracy'], 12.5)
        self.assertEqual(result_resp.data['data']['correct_count'], 1)
        self.assertEqual(len(result_resp.data['data']['question_details']), 8)


class ExamDraftContractTests(APITestCase):
    """学生端考试草稿与成绩隔离契约测试。"""

    def setUp(self):
        """构造草稿读写所需的班级、课程、题目与考试。"""
        self.student = User.objects.create_user(
            username='draft_student',
            password='pass123456',
            role='student',
        )
        self.teacher = User.objects.create_user(
            username='draft_teacher',
            password='pass123456',
            role='teacher',
        )
        self.course = Course.objects.create(
            name='草稿课程',
            created_by=self.teacher,
        )
        self.class_obj = Class.objects.create(
            name='草稿班级',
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
        )
        self.question = Question.objects.create(
            course=self.course,
            content='草稿题目',
            question_type='single_choice',
            options=[
                {'label': 'A', 'content': '正确'},
                {'label': 'B', 'content': '错误'},
            ],
            answer={'answer': 'A'},
            score=10,
            is_visible=True,
            created_by=self.teacher,
        )
        self.exam = Exam.objects.create(
            course=self.course,
            title='草稿考试',
            exam_type='chapter',
            status='published',
            pass_score=60,
            total_score=100,
            start_time=timezone.now() - timedelta(minutes=5),
            end_time=timezone.now() + timedelta(hours=1),
            created_by=self.teacher,
        )
        ExamQuestion.objects.create(
            exam=self.exam,
            question=self.question,
            score=10,
            order=0,
        )

    def test_draft_should_round_trip_answers_and_mark_list_status(self):
        """保存草稿后应可读回，列表也要标出可继续作答。"""
        api_client = _api_client(self)
        api_client.force_authenticate(user=self.student)

        draft_response = cast(Response, api_client.post(
            f'/api/student/exams/{_model_id(self.exam)}/draft',
            {'answers': {str(_model_id(self.question)): 'A', 'empty': ''}},
            format='json',
        ))

        self.assertEqual(draft_response.status_code, 200)
        self.assertEqual(draft_response.data['data']['answer_count'], 1)

        get_response = cast(Response, api_client.get(
            f'/api/student/exams/{_model_id(self.exam)}/draft',
        ))
        self.assertEqual(get_response.status_code, 200)
        self.assertTrue(get_response.data['data']['has_draft'])
        self.assertEqual(
            get_response.data['data']['answers'][str(_model_id(self.question))],
            'A',
        )

        list_response = cast(Response, api_client.get(
            f'/api/student/exams?course_id={_model_id(self.course)}',
        ))
        self.assertEqual(list_response.status_code, 200)
        exam_payload = list_response.data['data']['exams'][0]
        self.assertFalse(exam_payload['submitted'])
        self.assertTrue(exam_payload['has_draft'])
        self.assertEqual(exam_payload['draft_answer_count'], 1)

    def test_teacher_results_should_ignore_draft_submission(self):
        """草稿记录不能污染教师端成绩列表与统计。"""
        ExamSubmission.objects.create(
            exam=self.exam,
            user=self.student,
            answers={str(_model_id(self.question)): 'A'},
            score=None,
            status=ExamSubmission.STATUS_DRAFT,
            draft_saved_at=timezone.now(),
        )
        api_client = _api_client(self)
        api_client.force_authenticate(user=self.teacher)

        results_response = cast(Response, api_client.get(
            f'/api/teacher/exams/{_model_id(self.exam)}/results',
        ))
        self.assertEqual(results_response.status_code, 200)
        self.assertEqual(results_response.data['data']['total'], 0)

        analysis_response = cast(Response, api_client.get(
            f'/api/teacher/exams/{_model_id(self.exam)}/analysis',
        ))
        self.assertEqual(analysis_response.status_code, 200)
        self.assertEqual(analysis_response.data['data']['total_submissions'], 0)

    def test_draft_only_should_not_open_result_or_feedback(self):
        """只有草稿时不得生成成绩页或反馈报告。"""
        api_client = _api_client(self)
        api_client.force_authenticate(user=self.student)

        draft_response = cast(Response, api_client.post(
            f'/api/student/exams/{_model_id(self.exam)}/draft',
            {'answers': {str(_model_id(self.question)): 'A'}},
            format='json',
        ))
        self.assertEqual(draft_response.status_code, 200)

        result_response = cast(Response, api_client.get(
            f'/api/student/exams/{_model_id(self.exam)}/result',
        ))
        feedback_response = cast(Response, api_client.post(
            '/api/student/feedback/generate',
            {'exam_id': _model_id(self.exam)},
            format='json',
        ))
        ai_feedback_response = cast(Response, api_client.post(
            '/api/student/ai/feedback-report',
            {'exam_id': _model_id(self.exam)},
            format='json',
        ))

        self.assertEqual(result_response.status_code, 404)
        self.assertEqual(feedback_response.status_code, 404)
        self.assertEqual(ai_feedback_response.status_code, 404)
        submission = ExamSubmission.objects.get(exam=self.exam, user=self.student)
        self.assertEqual(submission.status, ExamSubmission.STATUS_DRAFT)
        self.assertIsNone(submission.score)

    def test_late_draft_save_should_not_overwrite_submitted_record(self):
        """正式提交后晚到的草稿保存不能把提交记录回写成草稿。"""
        api_client = _api_client(self)
        api_client.force_authenticate(user=self.student)

        draft_response = cast(Response, api_client.post(
            f'/api/student/exams/{_model_id(self.exam)}/draft',
            {'answers': {str(_model_id(self.question)): 'B'}},
            format='json',
        ))
        self.assertEqual(draft_response.status_code, 200)

        submit_response = cast(Response, api_client.post(
            f'/api/student/exams/{_model_id(self.exam)}/submit',
            {'answers': {str(_model_id(self.question)): 'A'}},
            format='json',
        ))
        self.assertEqual(submit_response.status_code, 200)

        late_draft_response = cast(Response, api_client.post(
            f'/api/student/exams/{_model_id(self.exam)}/draft',
            {'answers': {str(_model_id(self.question)): 'B'}},
            format='json',
        ))

        self.assertEqual(late_draft_response.status_code, 403)
        submission = ExamSubmission.objects.get(exam=self.exam, user=self.student)
        self.assertEqual(submission.status, ExamSubmission.STATUS_SUBMITTED)
        self.assertEqual(submission.answers[str(_model_id(self.question))], 'A')
        self.assertIsNotNone(submission.score)
        self.assertIsNone(submission.draft_saved_at)

    def test_draft_and_submit_should_respect_student_attempt_access(self):
        """草稿和提交接口不能绕过学生可作答门禁。"""
        api_client = _api_client(self)
        api_client.force_authenticate(user=self.student)
        future_exam = self._create_access_case_exam(
            title='未开考作业',
            start_time=timezone.now() + timedelta(hours=1),
        )
        unpublished_exam = self._create_access_case_exam(
            title='未发布作业',
            status='draft',
        )
        ended_exam = self._create_access_case_exam(
            title='已截止作业',
            end_time=timezone.now() - timedelta(minutes=1),
        )
        other_class = Class.objects.create(
            name='其他班级',
            teacher=self.teacher,
            course=self.course,
        )
        ClassCourse.objects.create(
            class_obj=other_class,
            course=self.course,
            published_by=self.teacher,
        )
        unrelated_exam = self._create_access_case_exam(
            title='其他班级作业',
            target_class=other_class,
        )

        blocked_cases = [
            (future_exam, 403),
            (unpublished_exam, 404),
            (ended_exam, 403),
            (unrelated_exam, 403),
        ]
        for exam, expected_status in blocked_cases:
            with self.subTest(exam=exam.title):
                draft_response = cast(Response, api_client.post(
                    f'/api/student/exams/{_model_id(exam)}/draft',
                    {'answers': {str(_model_id(self.question)): 'A'}},
                    format='json',
                ))
                submit_response = cast(Response, api_client.post(
                    f'/api/student/exams/{_model_id(exam)}/submit',
                    {'answers': {}},
                    format='json',
                ))

                self.assertEqual(draft_response.status_code, expected_status)
                self.assertEqual(submit_response.status_code, expected_status)

    def _create_access_case_exam(self, title, **overrides):
        """创建门禁测试用考试并关联当前题目。"""
        defaults = {
            'course': self.course,
            'title': title,
            'exam_type': 'chapter',
            'status': 'published',
            'pass_score': 60,
            'total_score': 100,
            'start_time': timezone.now() - timedelta(minutes=5),
            'end_time': timezone.now() + timedelta(hours=1),
            'created_by': self.teacher,
        }
        defaults.update(overrides)
        exam = Exam.objects.create(**defaults)
        ExamQuestion.objects.create(
            exam=exam,
            question=self.question,
            score=10,
            order=0,
        )
        return exam


class AnswerDisplayTests(APITestCase):
    def test_true_false_answer_display_should_be_human_readable(self):
        options = decorate_question_options(
            None,
            'true_false',
            student_answer='false',
            correct_answer=True,
        )

        self.assertEqual(build_answer_display('false', 'true_false', options), 'B. 错误')
        self.assertEqual(build_answer_display(True, 'true_false', options), 'A. 正确')


class TeacherExamCreateContractTests(APITestCase):
    """验证教师端考试创建兼容公开文档中的载荷字段。"""

    def setUp(self):
        """构造教师、课程与可加入试卷的题目。"""
        self.teacher = User.objects.create_user(
            username='contract_teacher',
            password='pass123456',
            role='teacher',
        )
        self.course = Course.objects.create(
            name='契约测试课程',
            created_by=self.teacher,
        )
        self.question = Question.objects.create(
            course=self.course,
            content='契约测试题目',
            question_type='single_choice',
            options=[
                {'label': 'A', 'content': '正确'},
                {'label': 'B', 'content': '错误'},
            ],
            answer={'answer': 'A'},
            score=10,
            is_visible=True,
            created_by=self.teacher,
        )
        _api_client(self).force_authenticate(user=self.teacher)

    def test_create_exam_should_accept_documented_question_ids_without_optional_times(self):
        """question_ids 兼容字段不应被 None 可选字段阻断。"""
        response = cast(Response, _api_client(self).post(
            '/api/teacher/exams/create',
            {
                'course_id': self.course.id,
                'title': '契约测试作业',
                'type': 'chapter',
                'question_ids': [self.question.id],
            },
            format='json',
        ))

        self.assertEqual(response.status_code, 200)
        exam = Exam.objects.get(id=response.data['data']['exam_id'])
        self.assertEqual(exam.exam_type, 'chapter')
        self.assertTrue(ExamQuestion.objects.filter(exam=exam, question=self.question).exists())


class TeacherExamManualGradingTests(APITestCase):
    """教师端人工批改单题接口测试。"""

    def setUp(self):
        """构造教师人工批改所需的作业提交上下文。"""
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
            status=ExamSubmission.STATUS_SUBMITTED,
        )
        _api_client(self).force_authenticate(user=self.teacher)

    def test_teacher_can_grade_subjective_question(self):
        """教师批改单题后应写回单题分、评语和提交总分。"""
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

    def test_teacher_grade_should_reject_score_over_question_score(self):
        """人工分不能超过题目分值。"""
        response = cast(Response, _api_client(self).post(
            f'/api/teacher/exams/{_model_id(self.exam)}/students/{_model_id(self.student)}/grade',
            {
                'question_id': _model_id(self.question),
                'score': 12,
            },
            format='json',
        ))

        self.assertEqual(response.status_code, 400)


class ExamAsyncFeedbackTests(APITestCase):
    def setUp(self):
        """构造异步反馈测试所需的课程、题目与考试上下文。"""
        self.student = User.objects.create_user(
            username='async_student',
            password='pass123456',
            role='student',
        )
        self.teacher = User.objects.create_user(
            username='async_teacher',
            password='pass123456',
            role='teacher',
        )
        self.course = Course.objects.create(
            name='异步反馈课程',
            created_by=self.teacher,
        )
        self.class_obj = Class.objects.create(
            name='异步反馈班级',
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
        )
        self.point = KnowledgePoint.objects.create(
            course=self.course,
            name='异步反馈知识点',
        )
        self.question = Question.objects.create(
            course=self.course,
            content='异步反馈题目',
            question_type='single_choice',
            options=[
                {'label': 'A', 'content': '正确'},
                {'label': 'B', 'content': '错误'},
            ],
            answer={'answer': 'A'},
            score=10,
            is_visible=True,
            created_by=self.teacher,
        )
        self.question.knowledge_points.add(self.point)
        self.exam = Exam.objects.create(
            course=self.course,
            title='异步反馈考试',
            exam_type='chapter',
            status='published',
            pass_score=60,
            total_score=100,
            created_by=self.teacher,
        )
        ExamQuestion.objects.create(
            exam=self.exam,
            question=self.question,
            score=10,
            order=0,
        )
        _api_client(self).force_authenticate(user=self.student)

    @patch('exams.reports.service.enqueue_feedback_report_on_commit')
    @patch('ai_services.services.kt.service.kt_service.predict_mastery')
    def test_submit_should_create_pending_report_and_enqueue_worker(self, mock_predict_mastery, mock_enqueue):
        mock_predict_mastery.return_value = {
            'predictions': {_model_id(self.point): 0.66},
            'confidence': 0.72,
            'model_type': 'builtin',
        }

        response = cast(Response, _api_client(self).post(
            f'/api/student/exams/{_model_id(self.exam)}/submit',
            {'answers': {str(_model_id(self.question)): 'A'}},
            format='json',
        ))

        self.assertEqual(response.status_code, 200)
        payload = response.data['data']
        self.assertEqual(payload['feedback_report']['status'], 'pending')

        report = FeedbackReport.objects.get(exam=self.exam, user=self.student)
        self.assertEqual(report.status, 'pending')
        self.assertEqual(report.overview['kt_analysis']['answer_count'], 1)
        called_kwargs = mock_predict_mastery.call_args.kwargs
        self.assertEqual(called_kwargs["course_id"], _model_id(self.course))
        self.assertEqual(called_kwargs["knowledge_points"], [_model_id(self.point)])
        self.assertEqual(called_kwargs["answer_history"][0]["question_id"], _model_id(self.question))
        mock_enqueue.assert_called_once_with(_model_id(report), force=True)

    @patch('exams.reports.service.enqueue_feedback_report_on_commit')
    @patch('ai_services.services.kt.service.kt_service.predict_mastery')
    def test_submit_should_use_question_level_history_for_question_online_kt(
        self,
        mock_predict_mastery,
        _mock_enqueue,
    ):
        """考试提交应保留每题一次的 question_id 历史，并显式传入目标知识点。"""
        second_point = KnowledgePoint.objects.create(
            course=self.course,
            name='第二知识点',
        )
        unrelated_point = KnowledgePoint.objects.create(
            course=self.course,
            name='非本次考试知识点',
        )
        self.question.knowledge_points.add(second_point)
        unbound_question = Question.objects.create(
            course=self.course,
            content='未绑定知识点但应进入 MEFKT 历史的题目',
            question_type='single_choice',
            options=[
                {'label': 'A', 'content': '正确'},
                {'label': 'B', 'content': '错误'},
            ],
            answer={'answer': 'A'},
            score=10,
            is_visible=True,
            created_by=self.teacher,
        )
        ExamQuestion.objects.create(
            exam=self.exam,
            question=unbound_question,
            score=10,
            order=1,
        )
        mock_predict_mastery.return_value = {
            'predictions': {
                _model_id(self.point): 0.66,
                _model_id(second_point): 0.71,
                _model_id(unrelated_point): 0.2,
            },
            'confidence': 0.72,
            'model_type': 'builtin',
        }

        response = cast(Response, _api_client(self).post(
            f'/api/student/exams/{_model_id(self.exam)}/submit',
            {
                'answers': {
                    str(_model_id(self.question)): 'A',
                    str(_model_id(unbound_question)): 'B',
                }
            },
            format='json',
        ))

        self.assertEqual(response.status_code, 200)
        called_kwargs = mock_predict_mastery.call_args.kwargs
        self.assertEqual(
            called_kwargs['knowledge_points'],
            [_model_id(self.point), _model_id(second_point)],
        )
        answer_history = called_kwargs['answer_history']
        self.assertEqual(len(answer_history), 2)
        self.assertEqual(answer_history[0]['question_id'], _model_id(self.question))
        self.assertEqual(
            answer_history[0]['knowledge_point_ids'],
            [_model_id(self.point), _model_id(second_point)],
        )
        self.assertEqual(answer_history[1]['question_id'], _model_id(unbound_question))
        self.assertIsNone(answer_history[1]['knowledge_point_id'])
        self.assertEqual(answer_history[1]['knowledge_point_ids'], [])
        persisted_predictions = FeedbackReport.objects.get(
            exam=self.exam,
            user=self.student,
        ).overview['kt_analysis']['predictions']
        self.assertNotIn(_model_id(unrelated_point), persisted_predictions)
        self.assertNotIn(str(_model_id(unrelated_point)), persisted_predictions)

    def test_get_feedback_should_return_pending_state(self):
        submission = ExamSubmission.objects.create(
            exam=self.exam,
            user=self.student,
            answers={str(_model_id(self.question)): 'A'},
            score=100,
            is_passed=True,
        )
        FeedbackReport.objects.create(
            user=self.student,
            exam=self.exam,
            exam_submission=submission,
            status='pending',
            overview={
                'score': 100,
                'total_score': 100,
                'passed': True,
                'correct_count': 1,
                'total_count': 1,
                'total_questions': 1,
                'accuracy': 100,
                'summary': '',
                'knowledge_gaps': [],
            },
        )

        response = cast(Response, _api_client(self).get(f'/api/student/feedback/{_model_id(self.exam)}'))

        self.assertEqual(response.status_code, 200)
        payload = response.data['data']
        self.assertEqual(payload['status'], 'pending')
        self.assertTrue(payload['pending'])
        self.assertEqual(len(payload['question_details']), 1)

    def test_feedback_history_should_list_submitted_reports_only(self):
        """反馈历史只展示正式提交产生的报告。"""
        submitted = ExamSubmission.objects.create(
            exam=self.exam,
            user=self.student,
            answers={str(_model_id(self.question)): 'A'},
            score=100,
            is_passed=True,
            status=ExamSubmission.STATUS_SUBMITTED,
        )
        completed_report = FeedbackReport.objects.create(
            user=self.student,
            exam=self.exam,
            exam_submission=submitted,
            status='completed',
            overview={
                'score': 100,
                'total_score': 100,
                'accuracy': 100,
                'summary': '正式报告摘要',
            },
            conclusion='正式报告结论',
        )
        draft_exam = Exam.objects.create(
            course=self.course,
            title='草稿报告不应出现',
            exam_type='chapter',
            status='published',
            pass_score=60,
            total_score=100,
            created_by=self.teacher,
        )
        draft_submission = ExamSubmission.objects.create(
            exam=draft_exam,
            user=self.student,
            answers={str(_model_id(self.question)): 'A'},
            status=ExamSubmission.STATUS_DRAFT,
        )
        FeedbackReport.objects.create(
            user=self.student,
            exam=draft_exam,
            exam_submission=draft_submission,
            status='pending',
            overview={'summary': '草稿报告摘要'},
        )
        orphan_exam = Exam.objects.create(
            course=self.course,
            title='无提交报告不应出现',
            exam_type='chapter',
            status='published',
            pass_score=60,
            total_score=100,
            created_by=self.teacher,
        )
        FeedbackReport.objects.create(
            user=self.student,
            exam=orphan_exam,
            status='completed',
            overview={'summary': '无提交报告摘要'},
            conclusion='无提交报告结论',
        )

        response = cast(Response, _api_client(self).get(
            f'/api/student/feedback?course_id={_model_id(self.course)}',
        ))

        self.assertEqual(response.status_code, 200)
        payload = response.data['data']
        self.assertEqual(payload['total'], 1)
        self.assertEqual(len(payload['reports']), 1)
        self.assertEqual(payload['reports'][0]['report_id'], _model_id(completed_report))
        self.assertEqual(payload['reports'][0]['summary'], '正式报告结论')
        self.assertEqual(payload['reports'][0]['status'], 'completed')

        draft_detail_response = cast(Response, _api_client(self).get(
            f'/api/student/feedback/{_model_id(draft_exam)}',
        ))
        orphan_detail_response = cast(Response, _api_client(self).get(
            f'/api/student/feedback/{_model_id(orphan_exam)}',
        ))
        invalid_course_response = cast(Response, _api_client(self).get(
            '/api/student/feedback?course_id=bad',
        ))

        self.assertEqual(draft_detail_response.status_code, 404)
        self.assertEqual(orphan_detail_response.status_code, 404)
        self.assertEqual(invalid_course_response.status_code, 400)


class FeedbackReportKTContractTests(APITestCase):
    """验证后台反馈报告中的 KT 调用契约。"""

    def setUp(self):
        """构造报告生成支持函数的最小考试上下文。"""
        self.student = User.objects.create_user(
            username='report_kt_student',
            password='pass123456',
            role='student',
        )
        self.teacher = User.objects.create_user(
            username='report_kt_teacher',
            password='pass123456',
            role='teacher',
        )
        self.course = Course.objects.create(
            name='报告 KT 课程',
            created_by=self.teacher,
        )
        self.point_a = KnowledgePoint.objects.create(
            course=self.course,
            name='报告知识点A',
        )
        self.point_b = KnowledgePoint.objects.create(
            course=self.course,
            name='报告知识点B',
        )
        self.unrelated_point = KnowledgePoint.objects.create(
            course=self.course,
            name='报告未观测知识点',
        )
        self.question = Question.objects.create(
            course=self.course,
            content='报告一题多点',
            question_type='single_choice',
            options=[
                {'label': 'A', 'content': '正确'},
                {'label': 'B', 'content': '错误'},
            ],
            answer={'answer': 'A'},
            score=10,
            is_visible=True,
            created_by=self.teacher,
        )
        self.question.knowledge_points.add(self.point_a, self.point_b)
        self.exam = Exam.objects.create(
            course=self.course,
            title='报告 KT 考试',
            exam_type='chapter',
            status='published',
            pass_score=60,
            total_score=100,
            created_by=self.teacher,
        )
        self.exam_question = ExamQuestion.objects.create(
            exam=self.exam,
            question=self.question,
            score=10,
            order=0,
        )
        self.submission = ExamSubmission.objects.create(
            exam=self.exam,
            user=self.student,
            answers={str(_model_id(self.question)): 'A'},
            score=100,
            is_passed=True,
        )
        self.report = FeedbackReport.objects.create(
            user=self.student,
            exam=self.exam,
            exam_submission=self.submission,
            status='pending',
        )

    def test_report_history_should_keep_one_record_per_question(self):
        """后台报告 KT 历史不应把一题多知识点展开成重复题目。"""
        answer_history = build_answer_history_records(
            [self.exam_question],
            self.submission.answers,
        )

        self.assertEqual(len(answer_history), 1)
        self.assertEqual(answer_history[0]['question_id'], _model_id(self.question))
        self.assertEqual(
            answer_history[0]['knowledge_point_ids'],
            [_model_id(self.point_a), _model_id(self.point_b)],
        )

    @patch('ai_services.services.kt.service.kt_service.predict_mastery')
    def test_report_refresh_should_filter_builtin_unobserved_predictions(
        self,
        mock_predict_mastery,
    ):
        """后台报告统计回退不能写入本次考试未覆盖的知识点。"""
        answer_history = build_answer_history_records(
            [self.exam_question],
            self.submission.answers,
        )
        mock_predict_mastery.return_value = {
            'predictions': {
                _model_id(self.point_a): 0.61,
                _model_id(self.point_b): 0.62,
                _model_id(self.unrelated_point): 0.3,
            },
            'confidence': 0.5,
            'model_type': 'builtin',
        }

        kt_analysis = refresh_kt_analysis(
            self.report,
            self.exam,
            self.student,
            answer_history,
        )

        called_kwargs = mock_predict_mastery.call_args.kwargs
        self.assertEqual(
            called_kwargs['knowledge_points'],
            [_model_id(self.point_a), _model_id(self.point_b)],
        )
        self.assertNotIn(_model_id(self.unrelated_point), kt_analysis['predictions'])
        self.assertFalse(
            KnowledgeMastery.objects.filter(
                user=self.student,
                course=self.course,
                knowledge_point=self.unrelated_point,
            ).exists()
        )
