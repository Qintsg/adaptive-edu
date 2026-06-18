"""Neo4j 服务基础连接与通用异常。"""

from __future__ import annotations

import logging
import time
from typing import TYPE_CHECKING, Optional

from django.conf import settings

from common.core.logging_utils import build_log_message

if TYPE_CHECKING:
    from neo4j import Driver, Query

try:
    from neo4j.exceptions import DriverError
except ImportError:

    class DriverError(Exception):
        """neo4j 未安装时使用的兼容驱动异常占位。"""


logger = logging.getLogger(__name__)

NEO4J_REQUIRED_MESSAGE = (
    "Neo4j 数据库不可用，知识图谱服务已停止处理本次请求。"
    "请检查 Neo4j 配置、账号密码和服务启动状态。"
)


class Neo4jUnavailableError(Exception):
    """Neo4j 数据库不可用异常。"""


class GraphRAGUnavailableError(Neo4jUnavailableError):
    """GraphRAG 图增强运行时不可用异常。"""


def get_required_neo4j_settings() -> tuple[str, str, str]:
    """读取 Neo4j 必填连接配置，未配置时返回空字符串。"""
    return (
        str(getattr(settings, "NEO4J_BOLT_URL", "") or "").strip(),
        str(getattr(settings, "NEO4J_USERNAME", "") or "").strip(),
        str(getattr(settings, "NEO4J_PASSWORD", "") or "").strip(),
    )


def is_neo4j_configured() -> bool:
    """判断 Neo4j 三项必填配置是否齐全。"""
    return all(get_required_neo4j_settings())


class Neo4jBaseMixin:
    """封装 Neo4j 驱动连接、可用性检查与通用辅助方法。"""

    def __init__(self):
        """初始化 Neo4j 连接缓存。"""
        self._driver: Optional["Driver"] = None
        self._is_available: Optional[bool] = None

    def reset_connection_state(self):
        """重置连接缓存，供同步前强制重试。"""
        driver = self._driver
        if driver is not None:
            try:
                driver.close()
            except (AttributeError, DriverError, OSError, RuntimeError, TypeError):
                pass
        self._driver = None
        self._is_available = None

    def _raise_unavailable(self, operation: str = "", detail: str = "") -> None:
        """抛出 Neo4j 不可用异常，禁止业务层继续回退。"""
        msg = NEO4J_REQUIRED_MESSAGE
        if operation:
            msg = f"[{operation}] {msg}"
        if detail:
            msg = f"{msg} {detail}"
        logger.error(
            build_log_message("neo4j.unavailable", operation=operation, detail=msg)
        )
        raise Neo4jUnavailableError(msg)

    @property
    def is_available(self) -> bool:
        """检查 Neo4j 是否可用。"""
        if self._is_available is None:
            self._is_available = self._check_connection()
        return self._is_available

    def _check_connection(self) -> bool:
        """检查 Neo4j 连接。"""
        if not is_neo4j_configured():
            logger.error("Neo4j连接配置缺失，知识图谱功能不可用")
            return False

        try:
            from neo4j import GraphDatabase
        except ImportError:
            logger.error("neo4j包未安装，知识图谱功能不可用")
            return False

        uri, username, password = get_required_neo4j_settings()

        last_error = None
        for attempt in range(3):
            driver = None
            try:
                driver = GraphDatabase.driver(uri, auth=(username, password))
                driver.verify_connectivity()
                self._driver = driver
                logger.debug("Neo4j连接成功")
                return True
            except Exception as error:
                last_error = error
                if driver:
                    driver.close()
                if attempt < 2:
                    time.sleep(1)
        logger.error("Neo4j连接失败: %s，知识图谱功能不可用", last_error)
        return False

    def _ensure_available(self):
        """确保 Neo4j 可用，否则抛出异常。"""
        if not self.is_available:
            self._raise_unavailable()

    def ensure_available(self) -> None:
        """对外显式校验 Neo4j 可用性。"""
        self._ensure_available()

    def verify_live_connection(self, operation: str = "verify_live_connection") -> None:
        """
        对当前 Neo4j 驱动执行轻量连通性校验。

        :param operation: 调用场景名称，用于错误日志定位。
        :return: None。
        :raises Neo4jUnavailableError: Neo4j 配置缺失、驱动缺失或连接失败。
        """
        try:
            driver = self._get_driver()
            driver.verify_connectivity()
            self._is_available = True
        except Exception as error:
            self.reset_connection_state()
            self._raise_unavailable(operation, detail=str(error))

    @staticmethod
    def _build_query(query_text: str) -> "Query":
        """将动态 Cypher 文本封装为 Neo4j Query 对象。"""
        from neo4j import Query

        return Query(query_text)

    def _get_driver(self) -> "Driver":
        """获取 Neo4j 驱动。"""
        if self._driver is None:
            self._ensure_available()
            from neo4j import GraphDatabase

            uri, username, password = get_required_neo4j_settings()
            self._driver = GraphDatabase.driver(uri, auth=(username, password))

        driver = self._driver
        if driver is None:
            raise Neo4jUnavailableError("Neo4j驱动初始化失败，无法创建会话。")
        return driver

    def get_driver(self) -> "Driver":
        """对外暴露当前可复用的 Neo4j 驱动。"""
        return self._get_driver()

    @staticmethod
    def _resolve_point_course_id(point_id: int) -> Optional[int]:
        """解析知识点所属课程，避免多课程图谱查询串课。"""
        from knowledge.models import KnowledgePoint

        return (
            KnowledgePoint.objects.filter(id=point_id)
            .values_list("course_id", flat=True)
            .first()
        )

    def close(self):
        """关闭 Neo4j 连接。"""
        driver = self._driver
        if driver is not None:
            driver.close()
            self._driver = None
