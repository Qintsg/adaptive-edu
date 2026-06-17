"""学生端 AI 助手与长任务 WebSocket consumer。"""

from __future__ import annotations

import asyncio
import logging

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer

from common.core.logging_utils import build_log_message
from common.neo4j.service import Neo4jUnavailableError
from ai_services.services.student.ai_streaming import (
    StudentAIStreamPlan,
    build_stream_done_payload,
    build_student_ai_stream_plan,
    iter_student_ai_stream_chunks,
)
from ai_services.api.student.chat import build_chat_response
from ai_services.services.ai_meta import attach_ai_meta
from ai_services.realtime.task_runner import (
    AITaskValidationError,
    SUPPORTED_AI_TASK_TYPES,
    execute_ai_task,
    get_task_stage_plan,
)
from ai_services.services.ai_task_records import (
    append_ai_task_progress,
    create_ai_task_record,
    mark_ai_task_completed,
    mark_ai_task_failed,
)

logger = logging.getLogger(__name__)
_STREAM_END = object()


def _error_event(message: str, *, error_code: str = "AI_STREAM_ERROR", code: int = 500) -> dict[str, object]:
    """构造与 HTTP 错误响应接近的 WebSocket error 事件。"""
    error_payload: dict[str, object] = {"type": error_code}
    return {
        "type": "error",
        "message": message,
        "code": code,
        "error_code": error_code,
        "error": error_payload,
    }


def _split_reply_chunks(reply_text: str, chunk_size: int = 90) -> list[str]:
    """将完整回复拆分为多个小块，便于前端逐步渲染。"""
    if not reply_text:
        return [""]
    return [
        reply_text[index : index + chunk_size]
        for index in range(0, len(reply_text), chunk_size)
    ]


def _next_stream_chunk(chunk_iterator):
    """读取下一个同步流式块，供异步 consumer 放入线程执行。"""
    return next(chunk_iterator, _STREAM_END)


class StudentAIChatConsumer(AsyncJsonWebsocketConsumer):
    """通过 WebSocket 向学生端输出 AI 助手回答。"""

    async def connect(self):
        """校验登录态并建立学生端聊天连接。"""
        user = self.scope.get("user")
        if not user or not getattr(user, "is_authenticated", False):
            await self.close(code=4401)
            return
        await self.accept()
        await self.send_json({"type": "ready"})

    async def receive_json(self, content, **kwargs):
        """处理学生端发来的问题并按块推送 AI 回复。"""
        question = str(content.get("question") or content.get("message") or "").strip()
        if not question:
            await self.send_json(_error_event("请输入问题", error_code="VALIDATION_ERROR", code=400))
            return

        course_id = content.get("course_id")
        point_id = content.get("point_id")
        knowledge_point = str(content.get("knowledge_point") or "").strip()
        course_name = str(content.get("course_name") or "").strip()
        history = content.get("history")
        history_items = history if isinstance(history, list) else []

        await self.send_json({"type": "start"})
        await self.send_json({"type": "stage", "stage": "retrieval", "message": "正在检索课程图谱证据"})
        try:
            plan = await database_sync_to_async(build_student_ai_stream_plan)(
                user=self.scope["user"],
                question=question,
                course_id=course_id,
                point_id=point_id,
                knowledge_point=knowledge_point,
                course_name=course_name,
                history=history_items,
            )
        except Neo4jUnavailableError as error:
            logger.error(build_log_message("student_ai.stream.neo4j_unavailable", error=error))
            await self.send_json(
                _error_event(
                    "Neo4j 数据库不可用，知识图谱问答暂时不可用",
                    error_code="NEO4J_UNAVAILABLE",
                    code=503,
                )
            )
            return
        except Exception as error:  # noqa: BLE001
            logger.error(build_log_message("student_ai.stream.plan_fail", error=error))
            await self._send_compatible_fallback(
                question=question,
                course_id=course_id,
                point_id=point_id,
                knowledge_point=knowledge_point,
                course_name=course_name,
            )
            return

        await self.send_json({"type": "stage", "stage": "generation", "message": "正在生成流式回答"})
        reply_parts: list[str] = []
        streamed = False
        try:
            chunk_iterator = iter_student_ai_stream_chunks(plan)
            while True:
                chunk = await asyncio.to_thread(_next_stream_chunk, chunk_iterator)
                if chunk is _STREAM_END:
                    break
                chunk_text = str(chunk)
                if not chunk_text:
                    continue
                streamed = True
                reply_parts.append(chunk_text)
                await self.send_json({"type": "chunk", "content": chunk_text})

            if not reply_parts:
                await self._send_plan_fallback(plan)
                return

            done_payload = build_stream_done_payload(
                plan=plan,
                reply="".join(reply_parts),
                streamed=streamed,
            )
            await self.send_json({"type": "done", **done_payload})
        except Exception as error:  # noqa: BLE001
            logger.error(build_log_message("student_ai.stream.emit_fail", error=error))
            await self._send_plan_fallback(plan)

    async def _send_plan_fallback(self, plan: StudentAIStreamPlan) -> None:
        """模型流式输出失败时发送计划内降级回复和 GraphRAG 元数据。"""
        reply_text = str(plan.fallback_reply or "").strip() or "当前证据不足，请补充更具体的问题后重试。"
        done_payload = build_stream_done_payload(
            plan=plan,
            reply=reply_text,
            streamed=False,
        )
        await self.send_json({"type": "done", **done_payload})

    async def _send_compatible_fallback(
        self,
        *,
        question: str,
        course_id,
        point_id,
        knowledge_point: str,
        course_name: str,
    ) -> None:
        """流式链路失败时复用原完整回答链路并继续按块推送。"""
        try:
            result = await database_sync_to_async(build_chat_response)(
                user=self.scope["user"],
                question=question,
                course_id=course_id,
                point_id=point_id,
                knowledge_point=knowledge_point,
                course_name=course_name,
            )
            result = attach_ai_meta(dict(result or {}))
            reply_text = str(result.get("reply") or "")
            for chunk in _split_reply_chunks(reply_text):
                await self.send_json({"type": "chunk", "content": chunk})
                await asyncio.sleep(0.01)
            await self.send_json(
                {
                    "type": "done",
                    "reply": reply_text,
                    "streamed": False,
                    "mode": result.get("mode", "graph_rag"),
                    "sources": result.get("sources", []),
                    "matched_point": result.get("matched_point"),
                    "query_modes": result.get("query_modes", []),
                    "key_points": result.get("key_points", []),
                    "ai_meta": result.get("ai_meta"),
                }
            )
        except Neo4jUnavailableError as error:
            logger.error(build_log_message("student_ai.stream.fallback_neo4j_unavailable", error=error))
            await self.send_json(
                _error_event(
                    "Neo4j 数据库不可用，知识图谱问答暂时不可用",
                    error_code="NEO4J_UNAVAILABLE",
                    code=503,
                )
            )
        except Exception as error:  # noqa: BLE001
            logger.error(build_log_message("student_ai.stream.fallback_fail", error=error))
            await self.send_json(
                _error_event(
                    "AI 助手暂时无法回复，请稍后重试。",
                )
            )


class StudentAITaskConsumer(AsyncJsonWebsocketConsumer):
    """通过 WebSocket 统一推送学生端 AI 长任务阶段与结果。"""

    async def connect(self):
        """校验登录态并建立 AI 任务连接。"""
        user = self.scope.get("user")
        if not user or not getattr(user, "is_authenticated", False):
            await self.close(code=4401)
            return
        await self.accept()
        await self.send_json({"type": "ready", "protocol": "ai_task.v1"})

    async def receive_json(self, content, **kwargs):
        """接收任务请求并发送 stage/result/done/error 事件。"""
        task_type = str(content.get("task_type") or "").strip()
        params = content.get("params")
        if not task_type:
            await self.send_json(
                _error_event(
                    "缺少 task_type 参数",
                    error_code="VALIDATION_ERROR",
                    code=400,
                )
            )
            return
        if task_type not in SUPPORTED_AI_TASK_TYPES:
            await self.send_json(
                _error_event(
                    "不支持的 AI 任务类型",
                    error_code="UNSUPPORTED_AI_TASK_TYPE",
                    code=400,
                )
            )
            return
        if params is not None and not isinstance(params, dict):
            await self.send_json(
                _error_event(
                    "params 参数必须是对象",
                    error_code="VALIDATION_ERROR",
                    code=400,
                )
            )
            return

        task_params = params if isinstance(params, dict) else {}
        task_record = await database_sync_to_async(create_ai_task_record)(
            user=self.scope["user"],
            task_type=task_type,
            params=task_params,
            transport="websocket",
        )
        task_id = task_record.id
        await self.send_json({"type": "start", "task_type": task_type, "task_id": task_id})
        queued_event = {
            "stage": "queued",
            "status": "running",
            "percent": 5,
            "message": "AI 任务已进入执行队列",
        }
        await database_sync_to_async(append_ai_task_progress)(task_record, queued_event)
        await self.send_json(
            {
                "type": "stage",
                "task_type": task_type,
                "task_id": task_id,
                **queued_event,
            }
        )

        try:
            execution_result = await database_sync_to_async(execute_ai_task)(
                user=self.scope["user"],
                task_type=task_type,
                params=task_params,
            )
        except AITaskValidationError as error:
            await database_sync_to_async(mark_ai_task_failed)(
                task_record,
                message=error.message,
                error_code=error.error_code,
                status_code=error.status_code,
            )
            await self.send_json(
                {
                    **_error_event(
                    error.message,
                    error_code=error.error_code,
                    code=error.status_code,
                    ),
                    "task_id": task_id,
                    "task_type": task_type,
                }
            )
            return
        except Neo4jUnavailableError as error:
            logger.error(build_log_message("ai_task.stream.neo4j_unavailable", task_type=task_type, error=error))
            await database_sync_to_async(mark_ai_task_failed)(
                task_record,
                message="Neo4j 数据库不可用，相关 AI 图谱任务已停止",
                error_code="NEO4J_UNAVAILABLE",
                status_code=503,
            )
            await self.send_json(
                {
                    **_error_event(
                    "Neo4j 数据库不可用，相关 AI 图谱任务已停止",
                    error_code="NEO4J_UNAVAILABLE",
                    code=503,
                    ),
                    "task_id": task_id,
                    "task_type": task_type,
                }
            )
            return
        except Exception as error:  # noqa: BLE001
            logger.error(build_log_message("ai_task.stream.fail", task_type=task_type, error=error))
            await database_sync_to_async(mark_ai_task_failed)(
                task_record,
                message="AI 任务暂时无法完成，请稍后重试。",
                error_code="AI_TASK_ERROR",
                status_code=500,
            )
            await self.send_json(
                {
                    **_error_event(
                    "AI 任务暂时无法完成，请稍后重试。",
                    error_code="AI_TASK_ERROR",
                    ),
                    "task_id": task_id,
                    "task_type": task_type,
                }
            )
            return

        task_record = await database_sync_to_async(mark_ai_task_completed)(
            task_record,
            result=execution_result.result,
            progress_events=[queued_event, *execution_result.progress_events],
        )
        for event in execution_result.progress_events:
            await self.send_json(
                {
                    "type": "progress",
                    "task_type": task_type,
                    "task_id": task_id,
                    **event,
                }
            )
        await self.send_json(
            {
                "type": "result",
                "task_type": task_type,
                "task_id": task_id,
                "result": execution_result.result,
            }
        )
        await self.send_json(
            {
                "type": "done",
                "task_type": task_type,
                "task_id": task_id,
                "result": execution_result.result,
                "progress_events": execution_result.progress_events,
                "message": execution_result.message,
                "task": {
                    "task_id": task_record.id,
                    "status": task_record.status,
                },
            }
        )
