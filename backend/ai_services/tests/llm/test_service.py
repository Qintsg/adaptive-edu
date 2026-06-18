"""Regression tests for AI-facing student and search services."""

import json
from types import SimpleNamespace
from unittest.mock import Mock, patch

from django.test import SimpleTestCase, override_settings


class LLMProviderConfigTests(SimpleTestCase):
    """Validate unified OpenAI-compatible LLM configuration resolution."""

    @override_settings(
        LLM_BASE_URL="https://llm-gateway.example.edu/v1",
        LLM_API_KEY="gateway-demo-key",
    )
    def test_llm_service_should_default_to_deepseek_v4_policy_with_unified_gateway(self):
        """Default service should use DeepSeek V4 policy and the unified OpenAI-compatible gateway."""
        from ai_services.services.llm.service import LLMService

        service = LLMService()

        self.assertEqual(service.provider_name, "deepseek")
        self.assertEqual(service.planned_model_family, "deepseek-v4-pro/flash")
        self.assertEqual(service.resolved_api_key, "gateway-demo-key")
        self.assertEqual(service.resolved_base_url, "https://llm-gateway.example.edu/v1")
        self.assertEqual(service.api_format, "openai-compatible")

    @override_settings(
        LLM_BASE_URL="https://llm-gateway.example.edu/v1",
        LLM_API_KEY="gateway-demo-key",
    )
    def test_llm_service_should_keep_other_models_in_code_on_unified_gateway(self):
        """Code-level model overrides should not require provider-specific env keys."""
        from ai_services.services.llm.service import LLMService

        service = LLMService(model_name="ByteDance-Seed-1.8")

        self.assertEqual(service.provider_name, "doubao")
        self.assertEqual(service.resolved_api_key, "gateway-demo-key")
        self.assertEqual(service.resolved_base_url, "https://llm-gateway.example.edu/v1")
        self.assertEqual(service.api_format, "openai-compatible")

    @override_settings(
        LLM_API_KEY="deepseek-demo-key",
        LLM_BASE_URL="https://api.deepseek.com",
        LLM_HTTP_PROXY="http://127.0.0.1:8080",
        LLM_HTTPS_PROXY="http://127.0.0.1:8443",
        HTTP_PROXY="http://127.0.0.1:8080",
        HTTPS_PROXY="http://127.0.0.1:8443",
    )
    @patch("ai_services.services.llm.service.import_module")
    def test_llm_service_should_attach_https_proxy_to_chat_client(
        self, mock_import_module
    ):
        """HTTPS model gateways should use the configured HTTPS proxy when initializing ChatOpenAI."""
        from ai_services.services.llm.service import LLMService

        chat_openai_class = Mock(return_value=Mock())
        mock_import_module.return_value = SimpleNamespace(ChatOpenAI=chat_openai_class)

        service = LLMService()
        service._create_llm_client(request_timeout=12, max_retries=0)

        self.assertEqual(service.resolved_proxy_url, "http://127.0.0.1:8443")
        self.assertEqual(
            chat_openai_class.call_args.kwargs["openai_proxy"],
            "http://127.0.0.1:8443",
        )

    @override_settings(
        LLM_API_KEY="deepseek-demo-key",
        LLM_BASE_URL="https://api.deepseek.com",
        LLM_LOW_REASONING_MODE=False,
    )
    @patch("ai_services.services.llm.service.import_module")
    def test_llm_service_should_use_flash_for_default_non_thinking_mode(
        self,
        mock_import_module,
    ):
        """Default low-latency calls should use Flash and send the non-thinking gateway flag."""
        from ai_services.services.llm.service import LLMService

        chat_openai_class = Mock(return_value=Mock())
        mock_import_module.return_value = SimpleNamespace(ChatOpenAI=chat_openai_class)

        service = LLMService()
        service._create_llm_client(request_timeout=12, max_retries=0)

        self.assertEqual(service.provider_name, "deepseek")
        self.assertEqual(chat_openai_class.call_args.kwargs["model"], "deepseek-v4-flash")
        self.assertEqual(
            chat_openai_class.call_args.kwargs["extra_body"],
            {"thinking": {"type": "disabled"}},
        )
        self.assertEqual(chat_openai_class.call_args.kwargs["temperature"], 0.3)
        self.assertNotIn("reasoning_effort", chat_openai_class.call_args.kwargs)

    @override_settings(
        LLM_API_KEY="deepseek-demo-key",
        LLM_BASE_URL="https://api.deepseek.com",
        LLM_LOW_REASONING_MODE=False,
    )
    @patch("ai_services.services.llm.service.import_module")
    def test_high_reasoning_call_should_enable_thinking_and_depth(
        self,
        mock_import_module,
    ):
        """Reasoning-heavy business calls should use Pro and enable DeepSeek thinking."""
        from ai_services.services.llm.service import LLMService

        chat_openai_class = Mock(return_value=Mock())
        mock_import_module.return_value = SimpleNamespace(ChatOpenAI=chat_openai_class)

        service = LLMService()
        service._create_llm_client(
            request_timeout=12,
            max_retries=0,
            call_type="profile_analysis",
        )

        self.assertEqual(
            chat_openai_class.call_args.kwargs["extra_body"],
            {"thinking": {"type": "enabled"}},
        )
        self.assertEqual(chat_openai_class.call_args.kwargs["model"], "deepseek-v4-pro")
        self.assertEqual(chat_openai_class.call_args.kwargs["reasoning_effort"], "high")
        self.assertNotIn("temperature", chat_openai_class.call_args.kwargs)

    @override_settings(
        LLM_API_KEY="deepseek-demo-key",
        LLM_BASE_URL="https://api.deepseek.com",
        LLM_LOW_REASONING_MODE=True,
    )
    @patch("ai_services.services.llm.service.import_module")
    def test_low_reasoning_mode_should_disable_all_thinking(
        self,
        mock_import_module,
    ):
        """Global acceleration mode should use Flash and close thinking even for reasoning-heavy calls."""
        from ai_services.services.llm.service import LLMService

        chat_openai_class = Mock(return_value=Mock())
        mock_import_module.return_value = SimpleNamespace(ChatOpenAI=chat_openai_class)

        service = LLMService()
        service._create_llm_client(
            request_timeout=12,
            max_retries=0,
            call_type="profile_analysis",
        )

        self.assertEqual(
            chat_openai_class.call_args.kwargs["extra_body"],
            {"thinking": {"type": "disabled"}},
        )
        self.assertEqual(chat_openai_class.call_args.kwargs["model"], "deepseek-v4-flash")
        self.assertNotIn("reasoning_effort", chat_openai_class.call_args.kwargs)

    @override_settings(
        LLM_API_KEY="deepseek-demo-key",
        LLM_BASE_URL="https://api.deepseek.com",
        LLM_LOW_REASONING_MODE=False,
    )
    @patch("ai_services.services.llm.service.import_module")
    def test_external_resource_recommendation_should_enable_provider_web_search(
        self,
        mock_import_module,
    ):
        """External resource recommendations should use provider-native web search directly."""
        from ai_services.services.llm.service import LLMService

        mock_llm = Mock()
        mock_llm.invoke.return_value = SimpleNamespace(
            content=(
                '{"resources":[{"title":"数组基础教程","url":"https://example.com/array",'
                '"type":"document","reason":"该资源适合数组基础入门学习。"}]}'
            )
        )
        chat_openai_class = Mock(return_value=mock_llm)
        mock_import_module.return_value = SimpleNamespace(ChatOpenAI=chat_openai_class)

        service = LLMService()
        result = service.recommend_external_resources(
            point_name="数组基础",
            student_mastery=0.2,
            course_name="数据结构",
            count=1,
        )

        self.assertEqual(result["resources"][0]["url"], "https://example.com/array")
        self.assertEqual(
            chat_openai_class.call_args.kwargs["extra_body"],
            {"enable_search": True, "thinking": {"type": "disabled"}},
        )

    def test_llm_json_parser_should_ignore_think_blocks(self):
        """Reasoning traces should not prevent structured JSON parsing."""
        from ai_services.services.llm.service import LLMService

        result = LLMService._parse_json_response(
            '<think>内部推理内容</think>{"summary": "最终答案"}'
        )

        self.assertEqual(result["summary"], "最终答案")


class LLMServiceRoutingTests(SimpleTestCase):
    """Guard against recursive agent routing in regular LLM calls."""

    @staticmethod
    def _build_service():
        from ai_services.services.llm.service import LLMService

        service = LLMService()
        service._api_key = "demo-key"
        return service

    def test_call_with_fallback_should_skip_agent_for_profile_analysis(self):
        """Profile analysis should go straight to the LLM client instead of the agent."""
        service = self._build_service()
        mock_llm = Mock()
        mock_llm.invoke.return_value = SimpleNamespace(
            content='{"summary": "直连LLM结果"}'
        )
        service._get_llm_for_policy = Mock(return_value=mock_llm)
        service._get_agent_service = Mock(
            return_value=Mock(
                is_available=True,
                invoke_json=Mock(return_value={"summary": "agent结果"}),
            )
        )

        result = service.call_with_fallback(
            prompt="请生成画像摘要",
            call_type="profile_analysis",
            fallback_response={"summary": "fallback"},
        )

        service._get_agent_service.assert_not_called()
        service._get_llm_for_policy.assert_called_once()
        mock_llm.invoke.assert_called_once()
        self.assertEqual(result["summary"], "直连LLM结果")

    def test_call_with_fallback_should_only_use_agent_for_explicit_agent_calls(self):
        """Only explicitly agent-scoped call types should enter the orchestration layer."""
        service = self._build_service()
        agent_service = Mock(is_available=True)
        agent_service.invoke_json.return_value = {"summary": "agent结果"}
        service._get_agent_service = Mock(return_value=agent_service)
        service._get_llm_for_policy = Mock()

        result = service.call_with_fallback(
            prompt="请规划多工具任务",
            call_type="agent_orchestration",
            fallback_response={"summary": "fallback"},
        )

        service._get_agent_service.assert_called_once()
        service._get_llm_for_policy.assert_not_called()
        self.assertEqual(result["summary"], "agent结果")


class LLMServiceLatencyPolicyTests(SimpleTestCase):
    """Ensure latency-sensitive AI routes fail fast instead of hanging behind the gateway."""

    @staticmethod
    def _build_service():
        from ai_services.services.llm.service import LLMService

        service = LLMService()
        service._api_key = "demo-key"
        return service

    def test_call_with_fallback_should_fast_fail_graph_rag_calls_without_repair(self):
        """GraphRAG answers should use a single attempt and skip JSON repair to stay within gateway budgets."""
        service = self._build_service()
        mock_llm = Mock()
        mock_llm.invoke.return_value = SimpleNamespace(content="这不是 JSON")
        service._get_llm_for_policy = Mock(return_value=mock_llm)
        service._repair_json_response = Mock(return_value={"answer": "修复结果"})

        fallback = {"answer": "fallback answer"}
        oversized_prompt = "图谱证据\n" + ("上下文片段-" * 2000)
        result = service.call_with_fallback(
            prompt=oversized_prompt,
            call_type="graph_rag_answer",
            fallback_response=fallback,
        )

        self.assertEqual(result["answer"], fallback["answer"])
        self.assertEqual(result["ai_meta"]["degrade_reason"], "llm_parse_error")
        self.assertEqual(mock_llm.invoke.call_count, 1)
        service._repair_json_response.assert_not_called()
        messages = mock_llm.invoke.call_args.args[0]
        human_prompt = messages[1].content
        self.assertLessEqual(
            len(human_prompt),
            service._resolve_execution_policy("graph_rag_answer").max_prompt_chars,
        )

    def test_call_with_fallback_should_keep_repair_for_profile_analysis(self):
        """Non-latency-sensitive calls should retain JSON repair to preserve richer AI output."""
        service = self._build_service()
        mock_llm = Mock()
        mock_llm.invoke.return_value = SimpleNamespace(content="这不是 JSON")
        service._get_llm_for_policy = Mock(return_value=mock_llm)
        service._repair_json_response = Mock(return_value={"summary": "修复后的画像"})

        result = service.call_with_fallback(
            prompt="请生成学习画像",
            call_type="profile_analysis",
            fallback_response={"summary": "fallback"},
        )

        service._repair_json_response.assert_called_once()
        self.assertEqual(result["summary"], "修复后的画像")

    def test_chat_policy_should_fast_fail_like_other_interactive_routes(self):
        """Chat fallback should stay inside the gateway-safe timeout budget."""
        service = self._build_service()

        policy = service._resolve_execution_policy("chat")

        self.assertEqual(
            policy.request_timeout_seconds, service.GATEWAY_SAFE_TIMEOUT_SECONDS
        )
        self.assertEqual(policy.max_retries, 0)
        self.assertEqual(policy.max_attempts, 1)
        self.assertFalse(policy.allow_repair)

    def test_stream_text_with_fallback_should_yield_model_chunks(self):
        """学生端流式聊天应逐块透传模型文本。"""
        service = self._build_service()
        mock_llm = Mock()
        mock_llm.stream.return_value = [
            SimpleNamespace(text="第一段"),
            SimpleNamespace(text="第二段"),
            SimpleNamespace(text=""),
        ]
        service._get_llm_for_policy = Mock(return_value=mock_llm)

        chunks = list(
            service.stream_text_with_fallback(
                prompt="请回答",
                call_type="chat",
                fallback_text="fallback",
            )
        )

        self.assertEqual(chunks, ["第一段", "第二段"])
        mock_llm.stream.assert_called_once()

    def test_stream_text_with_fallback_should_yield_fallback_when_model_missing(self):
        """模型不可用时流式入口应输出降级文本，避免前端空白。"""
        service = self._build_service()
        service._get_llm_for_policy = Mock(return_value=None)

        chunks = list(
            service.stream_text_with_fallback(
                prompt="请回答",
                call_type="chat",
                fallback_text="fallback",
            )
        )

        self.assertEqual(chunks, ["fallback"])

    def test_call_with_fallback_should_mark_missing_model_degradation(self):
        """模型不可用时结构化 fallback 必须带 ai_meta。"""
        service = self._build_service()
        service._get_llm_for_policy = Mock(return_value=None)

        result = service.call_with_fallback(
            prompt="请生成画像",
            call_type="profile_analysis",
            fallback_response={"summary": "fallback"},
        )

        self.assertEqual(result["summary"], "fallback")
        self.assertTrue(result["ai_meta"]["degraded"])
        self.assertEqual(result["ai_meta"]["degrade_reason"], "no_llm_key")

    def test_stream_text_with_fallback_should_yield_fallback_when_stream_fails_early(
        self,
    ):
        """流式调用首块前失败时应输出降级文本。"""
        service = self._build_service()
        mock_llm = Mock()
        mock_llm.stream.side_effect = RuntimeError("gateway timeout")
        service._get_llm_for_policy = Mock(return_value=mock_llm)

        chunks = list(
            service.stream_text_with_fallback(
                prompt="请回答",
                call_type="chat",
                fallback_text="fallback",
            )
        )

        self.assertEqual(chunks, ["fallback"])


class LangChainAgentProxyTests(SimpleTestCase):
    """Ensure the thin agent wrapper reuses the same proxy settings as LLMService."""

    @override_settings(
        LLM_API_KEY="deepseek-demo-key",
        LLM_BASE_URL="https://api.deepseek.com",
        LLM_LOW_REASONING_MODE=False,
        LLM_HTTP_PROXY="http://127.0.0.1:8080",
        LLM_HTTPS_PROXY="http://127.0.0.1:8443",
        HTTP_PROXY="http://127.0.0.1:8080",
        HTTPS_PROXY="http://127.0.0.1:8443",
    )
    @patch("langchain_openai.ChatOpenAI")
    def test_agent_service_should_forward_proxy_to_chat_openai(self, mock_chat_openai):
        """Agent ChatOpenAI client should receive the resolved gateway proxy."""
        from platform_ai.llm.agent import get_default_agent_service

        service = get_default_agent_service()
        service._get_model()

        self.assertEqual(
            mock_chat_openai.call_args.kwargs["openai_proxy"],
            "http://127.0.0.1:8443",
        )
        self.assertEqual(
            mock_chat_openai.call_args.kwargs["extra_body"],
            {"thinking": {"type": "enabled"}},
        )
        self.assertEqual(mock_chat_openai.call_args.kwargs["reasoning_effort"], "max")
        self.assertNotIn("temperature", mock_chat_openai.call_args.kwargs)

    def test_agent_graphrag_tool_should_call_public_payload_builder(self):
        """GraphRAG tool wiring should not reference the old private helper name."""
        from platform_ai.llm.agent import LangChainAgentService

        service = LangChainAgentService(
            model_name="deepseek-chat",
            api_key="demo-key",
            base_url="https://api.deepseek.com",
        )

        with (
            patch("langchain.tools.tool", side_effect=lambda func: func),
            patch(
                "platform_ai.llm.agent.build_course_graphrag_payload",
                return_value={"mode": "graph_rag", "matched_point_ids": [3]},
            ) as mock_payload_builder,
        ):
            tools = service._get_tools()
            payload = json.loads(
                tools[1](course_id=7, query="解释先修关系", point_id=3, limit=5)
            )

        self.assertEqual(payload["mode"], "graph_rag")
        mock_payload_builder.assert_called_once_with(
            course_id=7,
            query="解释先修关系",
            point_id=3,
            limit=5,
        )

    def test_agent_graphrag_tool_should_surface_neo4j_failures(self):
        """GraphRAG tool failures must stop the agent instead of returning an empty payload."""
        from common.neo4j.service import Neo4jUnavailableError
        from platform_ai.llm.agent import LangChainAgentService

        service = LangChainAgentService(
            model_name="deepseek-chat",
            api_key="demo-key",
            base_url="https://api.deepseek.com",
        )

        with (
            patch("langchain.tools.tool", side_effect=lambda func: func),
            patch(
                "platform_ai.llm.agent.build_course_graphrag_payload",
                side_effect=Neo4jUnavailableError("neo4j down"),
            ),
        ):
            tools = service._get_tools()
            with self.assertRaises(Neo4jUnavailableError):
                tools[1](course_id=7, query="解释先修关系", point_id=3, limit=5)

    def test_agent_invoke_should_surface_neo4j_failures_without_fallback(self):
        """Agent runtime must not hide Neo4j strong-dependency errors behind fallback JSON."""
        from common.neo4j.service import Neo4jUnavailableError
        from platform_ai.llm.agent import LangChainAgentService

        service = LangChainAgentService(
            model_name="deepseek-chat",
            api_key="demo-key",
            base_url="https://api.deepseek.com",
        )
        service._agent = Mock(
            invoke=Mock(side_effect=Neo4jUnavailableError("graph unavailable"))
        )

        with self.assertRaises(Neo4jUnavailableError):
            service.invoke_json(
                call_type="agent_orchestration",
                prompt="基于课程图谱回答",
                fallback_response={"summary": "fallback"},
            )

    def test_agent_invoke_should_detect_wrapped_neo4j_failures_without_fallback(self):
        """Wrapped tool errors containing Neo4j failures must still bypass fallback JSON."""
        from common.neo4j.service import Neo4jUnavailableError
        from platform_ai.llm.agent import LangChainAgentService

        wrapped_error = RuntimeError("tool call failed")
        wrapped_error.__cause__ = Neo4jUnavailableError("graph unavailable")
        service = LangChainAgentService(
            model_name="deepseek-chat",
            api_key="demo-key",
            base_url="https://api.deepseek.com",
        )
        service._agent = Mock(invoke=Mock(side_effect=wrapped_error))

        with self.assertRaises(Neo4jUnavailableError):
            service.invoke_json(
                call_type="agent_orchestration",
                prompt="基于课程图谱回答",
                fallback_response={"summary": "fallback"},
            )

    def test_agent_graphrag_runtime_errors_should_be_neo4j_unavailable(self):
        """Unexpected GraphRAG runtime errors should be exposed as strong-dependency failures."""
        from common.neo4j.service import Neo4jUnavailableError
        from platform_ai.llm.agent_graphrag import query_course_graph

        with patch(
            "platform_ai.rag.runtime.student_graphrag_runtime.query_graph",
            side_effect=RuntimeError("projection missing"),
        ):
            with self.assertRaises(Neo4jUnavailableError):
                query_course_graph(
                    course_id=7,
                    query="解释先修关系",
                    point_id=3,
                    point_name="数组",
                    limit=5,
                )

    def test_agent_graphrag_empty_evidence_should_be_neo4j_unavailable(self):
        """GraphRAG tools must reject empty evidence instead of allowing generic answers."""
        from common.neo4j.service import Neo4jUnavailableError
        from platform_ai.llm.agent_graphrag import build_course_graphrag_payload

        with patch(
            "platform_ai.rag.runtime.student_graphrag_runtime.query_graph",
            return_value={
                "context": "",
                "sources": [],
                "matched_point_ids": [],
                "generated_cypher": "",
            },
        ):
            with self.assertRaises(Neo4jUnavailableError):
                build_course_graphrag_payload(
                    course_id=7,
                    query="解释先修关系",
                    point_id=None,
                    limit=5,
                )


class FacadeGraphRAGLLMTests(SimpleTestCase):
    """Verify the custom GraphRAG adapter now targets the V2 LLM interface."""

    def test_facade_graphrag_llm_should_instantiate_without_legacy_warning(self):
        """Instantiation should no longer trigger the deprecated LLMInterface warning."""
        from neo4j_graphrag.llm import LLMInterfaceV2

        from platform_ai.rag.runtime import FacadeGraphRAGLLM

        with patch("neo4j_graphrag.llm.base.logger.warning") as mock_warning:
            llm = FacadeGraphRAGLLM()

        self.assertIsInstance(llm, LLMInterfaceV2)
        mock_warning.assert_not_called()

    def test_facade_graphrag_llm_should_accept_v2_message_lists(self):
        """The adapter should support V2-style message arrays in addition to legacy string prompts."""
        from platform_ai.rag.runtime import FacadeGraphRAGLLM

        call_with_fallback = Mock(
            return_value={"content": "MATCH (n) RETURN n LIMIT 5"}
        )
        mocked_facade = SimpleNamespace(
            is_available=True,
            service=SimpleNamespace(model_name="qwen-plus"),
            call_with_fallback=call_with_fallback,
        )

        with patch("platform_ai.rag.runtime.llm_facade", new=mocked_facade):
            llm = FacadeGraphRAGLLM()
            response = llm.invoke(
                [{"role": "user", "content": "请根据课程图谱生成 Cypher"}],
                response_format={"type": "json_object"},
            )

        self.assertEqual(response.content, "MATCH (n) RETURN n LIMIT 5")
        self.assertEqual(
            call_with_fallback.call_args.kwargs["call_type"],
            "graph_rag_text2cypher",
        )
