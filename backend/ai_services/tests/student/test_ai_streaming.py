"""学生端 AI 流式问答服务测试。"""

from types import SimpleNamespace
from unittest.mock import patch

from asgiref.sync import async_to_sync
from channels.testing import WebsocketCommunicator
from django.test import SimpleTestCase, TransactionTestCase

from common.neo4j.service import Neo4jUnavailableError
from ai_services.models import AITask
from ai_services.realtime.consumers import StudentAIChatConsumer, StudentAITaskConsumer
from ai_services.realtime.task_runner import AITaskExecutionResult
from ai_services.services.ai_task_queue import emit_task_event
from ai_services.services.student.ai_streaming import (
    StudentAIStreamPlan,
    build_generic_stream_plan,
    build_course_stream_plan,
    build_stream_done_payload,
)
from users.models import User


class StudentAIStreamingPlanTests(SimpleTestCase):
    """锁定学生端 AI 流式问答协议载荷。"""

    def test_done_payload_should_keep_stream_reply_and_metadata(self):
        """done 事件应保留完整回复、流式标记与 GraphRAG 元数据。"""
        plan = StudentAIStreamPlan(
            prompt="请基于证据回答",
            call_type="graph_rag_answer_stream",
            fallback_reply="fallback",
            metadata={
                "reply": "fallback",
                "sources": [{"title": "图谱证据", "kind": "graph_query"}],
                "mode": "neo4j_graphrag_tools",
                "query_modes": ["local", "graph_tools"],
                "key_points": ["课程A基础"],
                "matched_point": {"point_id": 3, "point_name": "共享知识点"},
            },
        )

        payload = build_stream_done_payload(plan=plan, reply="流式回答", streamed=True)

        self.assertEqual(payload["reply"], "流式回答")
        self.assertTrue(payload["streamed"])
        self.assertEqual(payload["mode"], "neo4j_graphrag_tools")
        self.assertEqual(payload["query_modes"], ["local", "graph_tools"])
        self.assertEqual(payload["key_points"], ["课程A基础"])
        self.assertEqual(payload["matched_point"]["point_id"], 3)
        self.assertFalse(payload["ai_meta"]["degraded"])
        self.assertEqual(payload["ai_meta"]["source_count"], 1)

    def test_generic_stream_plan_should_include_fallback_reply(self):
        """无课程图谱证据时仍应产生可展示的降级计划。"""
        plan = build_generic_stream_plan(
            question="如何复习数组？",
            course_id=7,
            knowledge_point="数组基础",
            course_name="数据结构",
        )

        self.assertEqual(plan.call_type, "chat")
        self.assertIn("如何复习数组", plan.fallback_reply)
        self.assertEqual(plan.metadata["mode"], "llm_fallback")
        self.assertEqual(plan.metadata["sources"], [])
        self.assertTrue(plan.metadata["ai_meta"]["degraded"])
        self.assertEqual(plan.metadata["ai_meta"]["degrade_reason"], "rag_miss")

    def test_generic_stream_plan_should_include_recent_history_context(self):
        """学习节点抽屉传入的最近对话应进入流式 prompt。"""
        plan = build_generic_stream_plan(
            question="那这个怎么练习？",
            course_id=7,
            knowledge_point="数组基础",
            course_name="数据结构",
            history=[
                {"role": "user", "content": "数组下标为什么从 0 开始？"},
                {"role": "assistant", "content": "它和地址偏移计算有关。"},
            ],
        )

        self.assertIn("# 最近对话", plan.prompt)
        self.assertIn("学生：数组下标为什么从 0 开始？", plan.prompt)
        self.assertIn("助手：它和地址偏移计算有关。", plan.prompt)

    @patch("ai_services.services.student.ai_streaming.student_learning_rag.prepare_course_answer_stream")
    @patch("ai_services.services.student.ai_streaming.point_from_search", return_value=None)
    @patch("ai_services.services.student.ai_streaming.match_points_by_query_text", return_value=[])
    def test_course_stream_plan_should_error_when_graph_has_no_evidence(
        self,
        _mock_match_points,
        _mock_point_from_search,
        mock_prepare_course_answer_stream,
    ):
        """带课程上下文的 GraphRAG 流式计划不能退化为通用聊天计划。"""
        mock_prepare_course_answer_stream.return_value = {
            "prompt": "graph prompt",
            "call_type": "graph_rag_course_answer_stream",
            "fallback_payload": {
                "answer": "",
                "sources": [],
                "matched_point_ids": [],
            },
            "matched_point_ids": [],
        }

        with self.assertRaises(Neo4jUnavailableError):
            build_course_stream_plan(
                user=SimpleNamespace(id=1),
                course_id=7,
                question="请给我课程级学习建议",
            )


class StudentAIStreamingConsumerTests(SimpleTestCase):
    """锁定学生端 AI WebSocket 的事件序列和降级语义。"""

    def _build_plan(self) -> StudentAIStreamPlan:
        """构造可复用的流式计划。"""
        return StudentAIStreamPlan(
            prompt="请回答数组问题",
            call_type="graph_rag_answer_stream",
            fallback_reply="fallback answer",
            metadata={
                "reply": "fallback answer",
                "sources": [{"title": "数组图谱", "kind": "graph_query"}],
                "mode": "neo4j_graphrag_tools",
                "query_modes": ["local", "graph_tools"],
                "key_points": ["数组"],
                "matched_point": {"point_id": 1, "point_name": "数组"},
            },
        )

    @staticmethod
    async def _connect_communicator() -> WebsocketCommunicator:
        """建立带已认证用户的 consumer 测试连接。"""
        communicator = WebsocketCommunicator(
            StudentAIChatConsumer.as_asgi(),
            "/ws/student/ai/chat",
        )
        communicator.scope["user"] = SimpleNamespace(is_authenticated=True, role="student")
        connected, _ = await communicator.connect()
        assert connected
        return communicator

    def test_websocket_should_reject_non_student_user(self):
        """非学生用户不能建立学生端 AI 聊天连接。"""

        async def run_case():
            communicator = WebsocketCommunicator(
                StudentAIChatConsumer.as_asgi(),
                "/ws/student/ai/chat",
            )
            communicator.scope["user"] = SimpleNamespace(is_authenticated=True, role="teacher")
            connected, close_code = await communicator.connect()
            return connected, close_code

        connected, close_code = async_to_sync(run_case)()

        self.assertFalse(connected)
        self.assertEqual(close_code, 4403)

    def test_websocket_should_emit_streaming_event_sequence(self):
        """真实流式路径应按 ready/start/stage/chunk/done 推送。"""
        plan = self._build_plan()

        async def run_case():
            communicator = await self._connect_communicator()
            try:
                ready_event = await communicator.receive_json_from()
                with (
                    patch(
                        "ai_services.realtime.consumers.build_student_ai_stream_plan",
                        return_value=plan,
                    ),
                    patch(
                        "ai_services.realtime.consumers.iter_student_ai_stream_chunks",
                        return_value=iter(["第一段", "第二段"]),
                    ),
                ):
                    await communicator.send_json_to(
                        {"question": "数组怎么学", "course_id": 7}
                    )
                    events = [await communicator.receive_json_from() for _ in range(6)]
            finally:
                await communicator.disconnect()
            return ready_event, events

        ready_event, events = async_to_sync(run_case)()

        self.assertEqual(ready_event["type"], "ready")
        self.assertEqual(
            [event["type"] for event in events],
            ["start", "stage", "stage", "chunk", "chunk", "done"],
        )
        self.assertEqual(events[1]["stage"], "retrieval")
        self.assertEqual(events[2]["stage"], "generation")
        self.assertEqual(events[3]["content"], "第一段")
        self.assertEqual(events[4]["content"], "第二段")
        self.assertEqual(events[5]["reply"], "第一段第二段")
        self.assertTrue(events[5]["streamed"])
        self.assertEqual(events[5]["matched_point"]["point_name"], "数组")
        self.assertFalse(events[5]["ai_meta"]["degraded"])
        self.assertEqual(events[5]["ai_meta"]["source_count"], 1)

    def test_websocket_should_use_plan_fallback_when_stream_has_no_chunks(self):
        """模型不可用或流式无输出时应直接输出计划内降级回复。"""
        plan = self._build_plan()

        async def run_case():
            communicator = await self._connect_communicator()
            try:
                ready_event = await communicator.receive_json_from()
                with (
                    patch(
                        "ai_services.realtime.consumers.build_student_ai_stream_plan",
                        return_value=plan,
                    ),
                    patch(
                        "ai_services.realtime.consumers.iter_student_ai_stream_chunks",
                        return_value=iter([]),
                    ),
                    patch(
                        "ai_services.realtime.consumers.build_chat_response",
                    ) as fallback_mock,
                ):
                    await communicator.send_json_to(
                        {"question": "链表怎么学", "course_id": 7}
                    )
                    events = [await communicator.receive_json_from() for _ in range(4)]
            finally:
                await communicator.disconnect()
            return ready_event, events, fallback_mock.call_count

        ready_event, events, fallback_call_count = async_to_sync(run_case)()

        self.assertEqual(ready_event["type"], "ready")
        self.assertEqual(
            [event["type"] for event in events],
            ["start", "stage", "stage", "done"],
        )
        self.assertEqual(events[3]["reply"], "fallback answer")
        self.assertFalse(events[3]["streamed"])
        self.assertEqual(events[3]["matched_point"]["point_name"], "数组")
        self.assertFalse(events[3]["ai_meta"]["degraded"])
        self.assertEqual(events[3]["ai_meta"]["source_count"], 1)
        self.assertEqual(fallback_call_count, 0)

    def test_websocket_should_use_compatible_fallback_when_plan_build_fails(self):
        """计划构建失败时仍应复用 HTTP 完整回答链路。"""
        fallback_result = {
            "reply": "完整回答",
            "mode": "graph_rag",
            "sources": [{"title": "旧链路证据"}],
            "matched_point": {"point_id": 2, "point_name": "链表"},
            "query_modes": ["local"],
            "key_points": ["链表"],
        }

        async def run_case():
            communicator = await self._connect_communicator()
            try:
                ready_event = await communicator.receive_json_from()
                with (
                    patch(
                        "ai_services.realtime.consumers.build_student_ai_stream_plan",
                        side_effect=RuntimeError("plan failed"),
                    ),
                    patch(
                        "ai_services.realtime.consumers.build_chat_response",
                        return_value=fallback_result,
                    ) as fallback_mock,
                ):
                    await communicator.send_json_to(
                        {"question": "链表怎么学", "course_id": 7}
                    )
                    events = [await communicator.receive_json_from() for _ in range(4)]
            finally:
                await communicator.disconnect()
            return ready_event, events, fallback_mock.call_count

        ready_event, events, fallback_call_count = async_to_sync(run_case)()

        self.assertEqual(ready_event["type"], "ready")
        self.assertEqual(
            [event["type"] for event in events],
            ["start", "stage", "chunk", "done"],
        )
        self.assertEqual(events[2]["content"], "完整回答")
        self.assertEqual(events[3]["reply"], "完整回答")
        self.assertFalse(events[3]["streamed"])
        self.assertEqual(events[3]["matched_point"]["point_name"], "链表")
        self.assertEqual(events[3]["ai_meta"]["source_count"], 1)
        self.assertEqual(fallback_call_count, 1)

    def test_websocket_should_return_error_when_graph_runtime_unavailable(self):
        """GraphRAG 强依赖错误应直接通过 WebSocket error 事件暴露。"""

        async def run_case():
            communicator = await self._connect_communicator()
            try:
                ready_event = await communicator.receive_json_from()
                with (
                    patch(
                        "ai_services.realtime.consumers.build_student_ai_stream_plan",
                        side_effect=Neo4jUnavailableError("graph unavailable"),
                    ),
                    patch(
                        "ai_services.realtime.consumers.build_chat_response",
                    ) as fallback_mock,
                ):
                    await communicator.send_json_to(
                        {"question": "链表怎么学", "course_id": 7}
                    )
                    events = [await communicator.receive_json_from() for _ in range(3)]
            finally:
                await communicator.disconnect()
            return ready_event, events, fallback_mock.call_count

        ready_event, events, fallback_call_count = async_to_sync(run_case)()

        self.assertEqual(ready_event["type"], "ready")
        self.assertEqual(
            [event["type"] for event in events],
            ["start", "stage", "error"],
        )
        self.assertIn("Neo4j 数据库不可用", events[2]["message"])
        self.assertEqual(events[2]["code"], 503)
        self.assertEqual(events[2]["error_code"], "NEO4J_UNAVAILABLE")
        self.assertEqual(events[2]["error"]["type"], "NEO4J_UNAVAILABLE")
        self.assertNotIn("details", events[2]["error"])
        self.assertEqual(fallback_call_count, 0)

    def test_websocket_fallback_should_preserve_neo4j_error_contract(self):
        """兼容完整回答链路遇到 Neo4j 不可用时仍应返回结构化图谱错误。"""

        async def run_case():
            communicator = await self._connect_communicator()
            try:
                ready_event = await communicator.receive_json_from()
                with (
                    patch(
                        "ai_services.realtime.consumers.build_student_ai_stream_plan",
                        side_effect=RuntimeError("plan broken"),
                    ),
                    patch(
                        "ai_services.realtime.consumers.build_chat_response",
                        side_effect=Neo4jUnavailableError("neo4j down"),
                    ) as fallback_mock,
                ):
                    await communicator.send_json_to(
                        {"question": "链表怎么学", "course_id": 7}
                    )
                    events = [await communicator.receive_json_from() for _ in range(3)]
            finally:
                await communicator.disconnect()
            return ready_event, events, fallback_mock.call_count

        ready_event, events, fallback_call_count = async_to_sync(run_case)()

        self.assertEqual(ready_event["type"], "ready")
        self.assertEqual(
            [event["type"] for event in events],
            ["start", "stage", "error"],
        )
        self.assertEqual(events[-1]["code"], 503)
        self.assertEqual(events[-1]["error_code"], "NEO4J_UNAVAILABLE")
        self.assertEqual(events[-1]["error"]["type"], "NEO4J_UNAVAILABLE")
        self.assertNotIn("details", events[-1]["error"])
        self.assertEqual(fallback_call_count, 1)

    def test_websocket_should_use_plan_fallback_when_stream_raises(self):
        """流式生成器异常时应保留已检索到的计划元数据。"""
        plan = self._build_plan()

        def broken_chunks():
            """模拟底层模型流在首块前抛出异常。"""
            raise RuntimeError("stream failed")
            yield "unreachable"

        async def run_case():
            communicator = await self._connect_communicator()
            try:
                ready_event = await communicator.receive_json_from()
                with (
                    patch(
                        "ai_services.realtime.consumers.build_student_ai_stream_plan",
                        return_value=plan,
                    ),
                    patch(
                        "ai_services.realtime.consumers.iter_student_ai_stream_chunks",
                        return_value=broken_chunks(),
                    ),
                    patch(
                        "ai_services.realtime.consumers.build_chat_response",
                    ) as fallback_mock,
                ):
                    await communicator.send_json_to(
                        {"question": "数组怎么学", "course_id": 7}
                    )
                    events = [await communicator.receive_json_from() for _ in range(4)]
            finally:
                await communicator.disconnect()
            return ready_event, events, fallback_mock.call_count

        ready_event, events, fallback_call_count = async_to_sync(run_case)()

        self.assertEqual(ready_event["type"], "ready")
        self.assertEqual(
            [event["type"] for event in events],
            ["start", "stage", "stage", "done"],
        )
        self.assertEqual(events[3]["reply"], "fallback answer")
        self.assertFalse(events[3]["streamed"])
        self.assertEqual(events[3]["sources"][0]["title"], "数组图谱")
        self.assertEqual(fallback_call_count, 0)


class StudentAITaskConsumerTests(SimpleTestCase):
    """锁定学生端 AI 长任务 WebSocket 统一协议。"""

    @staticmethod
    def _build_task_record(task_id: int = 17, status: str = "running") -> SimpleNamespace:
        """
        构造轻量任务记录替身。

        :param task_id: 任务 ID。
        :param status: 任务状态。
        :return: 任务记录替身。
        """
        return SimpleNamespace(id=task_id, status=status, progress_events=[])

    @staticmethod
    async def _connect_communicator(user=None) -> WebsocketCommunicator:
        """建立 AI 任务 consumer 测试连接。"""
        communicator = WebsocketCommunicator(
            StudentAITaskConsumer.as_asgi(),
            "/ws/ai/task/",
        )
        if user is not None:
            communicator.scope["user"] = user
        connected, _ = await communicator.connect()
        assert connected
        return communicator

    def test_task_websocket_should_reject_anonymous_user(self):
        """未认证用户不能建立 AI 任务连接。"""

        async def run_case():
            communicator = WebsocketCommunicator(
                StudentAITaskConsumer.as_asgi(),
                "/ws/ai/task/",
            )
            connected, close_code = await communicator.connect()
            return connected, close_code

        connected, close_code = async_to_sync(run_case)()

        self.assertFalse(connected)
        self.assertEqual(close_code, 4401)

    def test_task_websocket_should_reject_non_student_user(self):
        """非学生用户不能建立 AI 任务连接。"""

        async def run_case():
            communicator = WebsocketCommunicator(
                StudentAITaskConsumer.as_asgi(),
                "/ws/ai/task/",
            )
            communicator.scope["user"] = SimpleNamespace(is_authenticated=True, role="teacher")
            connected, close_code = await communicator.connect()
            return connected, close_code

        connected, close_code = async_to_sync(run_case)()

        self.assertFalse(connected)
        self.assertEqual(close_code, 4403)

    def test_task_websocket_should_emit_stage_result_and_done(self):
        """正常长任务应输出 ready/start/stage/progress/result/done。"""
        result_payload = {
            "run_id": 7,
            "status": "completed",
            "progress_events": [
                {"stage": "profile", "status": "completed", "percent": 100, "message": "完成"}
            ],
            "resources": [],
            "quality_report": {"status": "passed"},
            "path_suggestion": {"suggested_bindings": []},
            "warnings": [],
        }

        def enqueue_success(task, *, notify_group=None):
            """模拟后台队列完成任务并通过分组推送事件。"""
            progress_event = result_payload["progress_events"][0]
            emit_task_event(
                notify_group,
                {"type": "progress", "task_type": "learning_package", "task_id": task.id, **progress_event},
            )
            emit_task_event(
                notify_group,
                {"type": "result", "task_type": "learning_package", "task_id": task.id, "result": result_payload},
            )
            emit_task_event(
                notify_group,
                {
                    "type": "done",
                    "task_type": "learning_package",
                    "task_id": task.id,
                    "result": result_payload,
                    "progress_events": result_payload["progress_events"],
                    "message": "AI 任务已完成",
                    "task": {"task_id": task.id, "status": "completed"},
                },
            )
            return task

        async def run_case():
            communicator = await self._connect_communicator(
                SimpleNamespace(is_authenticated=True, id=1, role="student")
            )
            try:
                ready_event = await communicator.receive_json_from()
                with patch(
                    "ai_services.realtime.consumers.create_ai_task_record",
                    return_value=self._build_task_record(31),
                ), patch(
                    "ai_services.realtime.consumers.append_ai_task_progress",
                    side_effect=lambda task, _event: task,
                ), patch(
                    "ai_services.realtime.consumers.enqueue_ai_task",
                    side_effect=enqueue_success,
                ) as enqueue_mock:
                    await communicator.send_json_to(
                        {
                            "task_type": "learning_package",
                            "params": {"course_id": 3, "target": "补齐 Spark SQL"},
                        }
                    )
                    events = [await communicator.receive_json_from() for _ in range(5)]
            finally:
                await communicator.disconnect()
            return ready_event, events, enqueue_mock.call_args.kwargs

        ready_event, events, enqueue_kwargs = async_to_sync(run_case)()

        self.assertEqual(ready_event["type"], "ready")
        self.assertEqual(
            [event["type"] for event in events],
            ["start", "stage", "progress", "result", "done"],
        )
        self.assertEqual(events[0]["task_id"], 31)
        self.assertEqual(events[0]["task_type"], "learning_package")
        self.assertEqual(events[1]["stage"], "queued")
        self.assertEqual(events[1]["percent"], 5)
        self.assertEqual(events[-1]["result"]["run_id"], 7)
        self.assertEqual(events[-1]["progress_events"][0]["percent"], 100)
        self.assertEqual(enqueue_kwargs["notify_group"], "ai_task_31")

    def test_task_websocket_should_return_validation_error(self):
        """参数校验失败应返回结构化业务错误。"""

        def enqueue_validation_error(task, *, notify_group=None):
            """模拟后台队列返回业务校验错误。"""
            emit_task_event(
                notify_group,
                {
                    "type": "error",
                    "message": "请输入学习目标或选择知识点",
                    "code": 400,
                    "error_code": "AI_TASK_VALIDATION_ERROR",
                    "error": {"type": "AI_TASK_VALIDATION_ERROR"},
                    "task_id": task.id,
                    "task_type": "learning_package",
                },
            )
            return task

        async def run_case():
            communicator = await self._connect_communicator(
                SimpleNamespace(is_authenticated=True, id=1, role="student")
            )
            try:
                ready_event = await communicator.receive_json_from()
                with patch(
                    "ai_services.realtime.consumers.create_ai_task_record",
                    return_value=self._build_task_record(32),
                ), patch(
                    "ai_services.realtime.consumers.append_ai_task_progress",
                    side_effect=lambda task, _event: task,
                ), patch(
                    "ai_services.realtime.consumers.enqueue_ai_task",
                    side_effect=enqueue_validation_error,
                ):
                    await communicator.send_json_to({"task_type": "learning_package", "params": {"course_id": 3}})
                    events = [await communicator.receive_json_from() for _ in range(3)]
            finally:
                await communicator.disconnect()
            return ready_event, events

        ready_event, events = async_to_sync(run_case)()

        self.assertEqual(ready_event["type"], "ready")
        self.assertEqual(events[-1]["type"], "error")
        self.assertEqual(events[-1]["code"], 400)
        self.assertEqual(events[-1]["error_code"], "AI_TASK_VALIDATION_ERROR")
        self.assertIn("请输入学习目标", events[-1]["message"])

    def test_task_websocket_should_return_neo4j_error_without_fallback(self):
        """GraphRAG 强依赖失败必须直接暴露，不允许任务通道自行兜底。"""

        def enqueue_neo4j_error(task, *, notify_group=None):
            """模拟后台队列返回 Neo4j 强依赖错误。"""
            emit_task_event(
                notify_group,
                {
                    "type": "error",
                    "message": "Neo4j 数据库不可用，相关 AI 图谱任务已停止",
                    "code": 503,
                    "error_code": "NEO4J_UNAVAILABLE",
                    "error": {"type": "NEO4J_UNAVAILABLE"},
                    "task_id": task.id,
                    "task_type": "path_planning",
                },
            )
            return task

        async def run_case():
            communicator = await self._connect_communicator(
                SimpleNamespace(is_authenticated=True, id=1, role="student")
            )
            try:
                ready_event = await communicator.receive_json_from()
                with patch(
                    "ai_services.realtime.consumers.create_ai_task_record",
                    return_value=self._build_task_record(33),
                ), patch(
                    "ai_services.realtime.consumers.append_ai_task_progress",
                    side_effect=lambda task, _event: task,
                ), patch(
                    "ai_services.realtime.consumers.enqueue_ai_task",
                    side_effect=enqueue_neo4j_error,
                ) as enqueue_mock:
                    await communicator.send_json_to({"task_type": "path_planning", "params": {"course_id": 3}})
                    events = [await communicator.receive_json_from() for _ in range(3)]
            finally:
                await communicator.disconnect()
            return ready_event, events, enqueue_mock.call_count

        ready_event, events, enqueue_call_count = async_to_sync(run_case)()

        self.assertEqual(ready_event["type"], "ready")
        self.assertEqual([event["type"] for event in events], ["start", "stage", "error"])
        self.assertEqual(events[1]["stage"], "queued")
        self.assertEqual(events[-1]["code"], 503)
        self.assertEqual(events[-1]["error_code"], "NEO4J_UNAVAILABLE")
        self.assertEqual(events[-1]["error"]["type"], "NEO4J_UNAVAILABLE")
        self.assertNotIn("details", events[-1]["error"])
        self.assertEqual(enqueue_call_count, 1)


class StudentAITaskPersistenceTests(TransactionTestCase):
    """锁定 AI 长任务 WebSocket 持久化行为。"""

    @staticmethod
    async def _connect_communicator(user) -> WebsocketCommunicator:
        """
        建立 AI 任务 consumer 测试连接。

        :param user: 已认证用户。
        :return: WebSocket 测试连接。
        """
        communicator = WebsocketCommunicator(
            StudentAITaskConsumer.as_asgi(),
            "/ws/ai/task/",
        )
        communicator.scope["user"] = user
        connected, _ = await communicator.connect()
        assert connected
        return communicator

    def test_task_websocket_should_persist_completed_record(self):
        """任务成功时应创建 completed 记录并在事件中返回 task_id。"""
        user = User.objects.create_user(
            username="ai_task_stream_student",
            password="Test123456",
            role="student",
        )
        result_payload = {
            "run_id": 9,
            "status": "completed",
            "progress_events": [
                {"stage": "profile", "status": "completed", "percent": 100, "message": "完成"}
            ],
            "resources": [],
        }
        execution_result = AITaskExecutionResult(
            result=result_payload,
            progress_events=result_payload["progress_events"],
        )

        async def run_case():
            communicator = await self._connect_communicator(user)
            try:
                await communicator.receive_json_from()
                with (
                    patch("ai_services.services.ai_task_records.resolve_course_from_task_params", return_value=None),
                    patch(
                        "ai_services.services.ai_task_queue.execute_ai_task",
                        return_value=execution_result,
                    ),
                ):
                    await communicator.send_json_to(
                        {
                            "task_type": "learning_package",
                            "params": {"course_id": 3, "target": "补齐 Spark SQL"},
                        }
                    )
                    events = [await communicator.receive_json_from() for _ in range(5)]
            finally:
                await communicator.disconnect()
            return events

        events = async_to_sync(run_case)()

        task_id = events[0]["task_id"]
        task = AITask.objects.get(id=task_id)
        self.assertEqual(task.task_type, "learning_package")
        self.assertEqual(task.status, "completed")
        self.assertEqual(task.params["target"], "补齐 Spark SQL")
        self.assertEqual(task.result_payload["run_id"], 9)
        self.assertEqual(task.progress_events[0]["stage"], "queued")
        self.assertEqual(events[-1]["task"]["status"], "completed")

    def test_task_websocket_should_persist_neo4j_failed_record(self):
        """Neo4j 强依赖错误应持久化为 failed 记录。"""
        user = User.objects.create_user(
            username="ai_task_stream_failed_student",
            password="Test123456",
            role="student",
        )

        async def run_case():
            communicator = await self._connect_communicator(user)
            try:
                await communicator.receive_json_from()
                with (
                    patch("ai_services.services.ai_task_records.resolve_course_from_task_params", return_value=None),
                    patch(
                        "ai_services.services.ai_task_queue.execute_ai_task",
                        side_effect=Neo4jUnavailableError("neo4j down"),
                    ),
                ):
                    await communicator.send_json_to({"task_type": "path_planning", "params": {"course_id": 3}})
                    events = [await communicator.receive_json_from() for _ in range(3)]
            finally:
                await communicator.disconnect()
            return events

        events = async_to_sync(run_case)()

        task = AITask.objects.get(id=events[0]["task_id"])
        self.assertEqual(task.status, "failed")
        self.assertEqual(task.error_code, "NEO4J_UNAVAILABLE")
        self.assertEqual(task.status_code, 503)
        self.assertIn("Neo4j 数据库不可用", task.error_message)
