"""
环境诊断模块。

该模块只做只读检查，供命令行工具快速判断本地数据库、依赖和配置状态。
"""

from __future__ import annotations

import importlib.util
import os
from collections.abc import Iterable
from io import StringIO

from common.neo4j.service import neo4j_service
from tools.common import BASE_DIR, COURSE_RESOURCES_DIR
from tools.rag_status import collect_rag_overview


DEPENDENCY_PACKAGES = ("pandas", "openpyxl", "torch", "neo4j", "langchain", "requests")
LLM_KEY_ENV_NAMES = (
    "LLM_API_KEY",
)


def diagnose_env() -> None:
    """输出本地运行环境诊断结果。"""
    _print_header("环境诊断")
    _print_directory_section()
    _print_config_section()
    _print_database_section()
    _print_migration_section()
    _print_dependency_section(DEPENDENCY_PACKAGES)
    _print_llm_section()
    _print_data_summary_section()
    print("\n" + "=" * 50)


def _print_header(title: str) -> None:
    """打印诊断报告头部，保持 CLI 输出结构稳定。"""
    print("=" * 50)
    print(title)
    print("=" * 50)


def _print_directory_section() -> None:
    """检查关键目录是否存在且 media 目录是否可写。"""
    media_dir = BASE_DIR / "media"
    media_writable = media_dir.exists() and os.access(media_dir, os.W_OK)

    print("\n[目录]")
    print(f"  BASE_DIR: {BASE_DIR}")
    print(f"  课程资源目录: {COURSE_RESOURCES_DIR} ({_mark(COURSE_RESOURCES_DIR.exists())})")
    print(f"  media目录: {media_dir} ({'✓ 可写' if media_writable else '✗'})")


def _print_config_section() -> None:
    """检查仓库根配置文件是否存在。"""
    config_path = BASE_DIR / "config.ini"

    print("\n[配置文件]")
    print(f"  config.ini: {_mark(config_path.exists(), fail_text='✗ 缺失')}")


def _print_database_section() -> None:
    """检查 PostgreSQL 和 Neo4j 可用性。"""
    print("\n[数据库]")
    try:
        _check_postgres()
        print("  PostgreSQL: ✓ 连接正常")
    except Exception as exc:  # pragma: no cover - 诊断脚本需保留真实错误文本。
        print(f"  PostgreSQL: ✗ {exc}")

    print(f"  Neo4j: {'✓ 可用' if neo4j_service.is_available else '✗ 不可用'}")


def _check_postgres() -> None:
    """执行最小查询，验证 Django 当前数据库连接。"""
    from django.db import connection

    with connection.cursor() as cursor:
        cursor.execute("SELECT 1")


def collect_system_health() -> dict[str, object]:
    """
    汇总 HTTP 可消费的系统健康状态。

    :return: 系统健康状态。
    """
    checks = {
        "db": collect_database_health(),
        "neo4j": collect_neo4j_health(),
        "rag": collect_rag_overview(),
        "kt": collect_kt_health(),
        "llm": collect_llm_health(),
    }
    status = "ok"
    if any(item.get("status") == "error" for item in checks.values() if isinstance(item, dict)):
        status = "error"
    elif any(item.get("status") in {"degraded", "disabled"} for item in checks.values() if isinstance(item, dict)):
        status = "degraded"
    return {
        "status": status,
        "checks": checks,
    }


def collect_database_health() -> dict[str, object]:
    """
    检查 PostgreSQL 连接与迁移状态。

    :return: 数据库健康状态。
    """
    try:
        _check_postgres()
        unapplied = _get_unapplied_migrations()
    except Exception as exc:  # pragma: no cover - HTTP 健康检查需保留现场错误。
        return {"status": "error", "message": str(exc), "unapplied_migration_count": None}
    return {
        "status": "ok" if not unapplied else "degraded",
        "message": "connected" if not unapplied else "存在未应用迁移",
        "unapplied_migration_count": len(unapplied),
        "unapplied_migrations": unapplied[:10],
    }


def collect_neo4j_health() -> dict[str, object]:
    """
    检查 Neo4j 配置和可用性。

    :return: Neo4j 健康状态。
    """
    if not neo4j_configured():
        return {
            "status": "disabled",
            "message": "Neo4j 未配置，系统使用 PostgreSQL 图谱回退",
            "available": False,
        }
    return {
        "status": "ok" if neo4j_service.is_available else "error",
        "message": "available" if neo4j_service.is_available else "Neo4j 不可用",
        "available": bool(neo4j_service.is_available),
    }


def neo4j_configured() -> bool:
    """
    判断当前环境是否显式配置 Neo4j。

    :return: 是否配置。
    """
    return any(os.environ.get(name) for name in ("NEO4J_URI", "NEO4J_URL", "NEO4J_PASSWORD"))


def collect_kt_health() -> dict[str, object]:
    """
    读取 MEFKT 模型核心状态。

    :return: KT 健康状态。
    """
    try:
        from tools.mefkt.paths import MEFKT_META_PATH, MEFKT_MODEL_PATH
    except Exception as exc:  # pragma: no cover - 工具依赖异常需透出。
        return {"status": "error", "message": str(exc)}
    status = {
        "status": "ok" if MEFKT_MODEL_PATH.exists() else "degraded",
        "model_exists": MEFKT_MODEL_PATH.exists(),
        "model_path": str(MEFKT_MODEL_PATH),
        "metadata_path": str(MEFKT_META_PATH),
    }
    if MEFKT_META_PATH.exists():
        import json

        metadata = json.loads(MEFKT_META_PATH.read_text(encoding="utf-8"))
        status.update({
            "runtime_schema": metadata.get("runtime_schema"),
            "training_dataset": metadata.get("training_dataset"),
            "item_count": metadata.get("item_count"),
            "question_online_enabled": metadata.get("question_online_enabled", False),
        })
    return status


def collect_llm_health() -> dict[str, object]:
    """
    检查 LLM Key 配置，不发起外部调用。

    :return: LLM 配置状态。
    """
    configured_key = _first_configured_env(LLM_KEY_ENV_NAMES)
    return {
        "status": "ok" if configured_key else "disabled",
        "configured": bool(configured_key),
        "base_url": os.environ.get("LLM_BASE_URL", "https://api.deepseek.com") or "https://api.deepseek.com",
        "message": "LLM API Key 已配置" if configured_key else "LLM API Key 未配置，将使用降级能力",
    }


def _print_migration_section() -> None:
    """展示未应用迁移的数量和前几项名称。"""
    print("\n[迁移状态]")
    try:
        unapplied_migrations = _get_unapplied_migrations()
    except Exception as exc:  # pragma: no cover - 本地诊断需要捕获配置/数据库异常。
        print(f"  ✗ 无法检查迁移状态: {exc}")
        return

    if not unapplied_migrations:
        print("  ✓ 所有迁移已应用")
        return

    print(f"  ✗ {len(unapplied_migrations)} 个未应用的迁移:")
    for migration_name in unapplied_migrations[:5]:
        print(f"    - {migration_name}")


def _get_unapplied_migrations() -> list[str]:
    """调用 Django showmigrations 并解析未应用项。"""
    from django.core.management import call_command

    output_buffer = StringIO()
    call_command("showmigrations", "--list", stdout=output_buffer)
    return [
        line.strip()
        for line in output_buffer.getvalue().splitlines()
        if "[ ]" in line
    ]


def _print_dependency_section(package_names: Iterable[str]) -> None:
    """检查 Python 依赖是否可被当前解释器发现。"""
    print("\n[依赖包]")
    for package_name in package_names:
        installed = importlib.util.find_spec(package_name) is not None
        print(f"  {package_name}: {_mark(installed, fail_text='✗ 未安装')}")


def _print_llm_section() -> None:
    """展示当前 LLM 相关环境变量的有效配置。"""
    llm_key = _first_configured_env(LLM_KEY_ENV_NAMES)

    print("\n[API密钥]")
    print(f"  LLM API Key: {'✓ 已配置' if llm_key else '✗ 未配置'}")
    print("  LLM_MODEL_POLICY: deepseek-v4-pro/flash")
    print(f'  LLM_BASE_URL: {os.environ.get("LLM_BASE_URL", "https://api.deepseek.com") or "https://api.deepseek.com"}')
    print(f'  LLM_LOW_REASONING_MODE: {os.environ.get("LLM_LOW_REASONING_MODE", "False") or "False"}')


def _first_configured_env(env_names: Iterable[str]) -> str:
    """返回第一个已配置的环境变量值。"""
    for env_name in env_names:
        env_value = os.environ.get(env_name)
        if env_value:
            return env_value
    return ""


def _print_data_summary_section() -> None:
    """查询核心业务表规模，帮助确认演示/开发数据状态。"""
    print("\n[数据摘要]")
    try:
        summary = _collect_data_summary()
    except Exception as exc:  # pragma: no cover - 诊断命令需要直接展示现场异常。
        print(f"  ✗ 查询失败: {exc}")
        return

    print(
        "  用户: "
        f"{summary['users']} (学生: {summary['students']}, 教师: {summary['teachers']})"
    )
    print(f"  课程: {summary['courses']}")
    print(f"  知识点: {summary['knowledge_points']}")
    print(f"  题目: {summary['questions']}")
    print(f"  考试: {summary['exams']}")


def _collect_data_summary() -> dict[str, int]:
    """集中统计数据，避免诊断入口函数直接触碰多个模型。"""
    from assessments.models import Question
    from courses.models import Course
    from exams.models import Exam
    from knowledge.models import KnowledgePoint
    from users.models import User

    return {
        "users": User.objects.count(),
        "students": User.objects.filter(role="student").count(),
        "teachers": User.objects.filter(role="teacher").count(),
        "courses": Course.objects.count(),
        "knowledge_points": KnowledgePoint.objects.count(),
        "questions": Question.objects.count(),
        "exams": Exam.objects.count(),
    }


def _mark(condition: bool, *, fail_text: str = "✗") -> str:
    """统一 CLI 成功/失败标记文本。"""
    return "✓" if condition else fail_text
