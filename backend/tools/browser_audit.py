#!/user/bin/env python
# -*- coding: UTF-8 -*-
"""
浏览器巡检脚本包装器。

@Project : adaptive-edu
@File : browser_audit.py
@Author : Qintsg
@Date : 2026-06-18
"""

from __future__ import annotations

import subprocess
from pathlib import Path


def browser_audit(
    frontend_url: str = 'http://127.0.0.1:3000',
    api_base_url: str = 'http://127.0.0.1:8000',
    output_dir: str | None = None,
    scenario: str = 'audit',
    theme: str = 'light',
    viewport: str = 'desktop',
    headed: bool = False,
) -> None:
    """
    运行前端 Playwright 巡检脚本。

    :param frontend_url: 前端访问地址。
    :param api_base_url: 后端 API 基础地址。
    :param output_dir: 巡检报告和截图输出目录。
    :param scenario: 巡检场景名称。
    :param theme: 预置前端主题偏好。
    :param viewport: 浏览器视口预设。
    :param headed: 是否使用有头浏览器。
    :return: 无返回值；巡检失败时抛出 RuntimeError。
    """
    root_dir = Path(__file__).resolve().parents[2]
    script_path = root_dir / 'frontend' / 'scripts' / 'browser-audit.mjs'
    if not script_path.exists():
        raise FileNotFoundError(f'未找到浏览器巡检脚本: {script_path}')

    args = [
        'node',
        str(script_path),
        '--frontend-url',
        frontend_url,
        '--api-base-url',
        api_base_url,
        '--scenario',
        scenario,
        '--theme',
        theme,
        '--viewport',
        viewport,
    ]
    if output_dir:
        args.extend(['--output-dir', output_dir])
    if headed:
        args.append('--headed')

    # Run from the frontend workspace so Node resolves local dependencies exactly
    # as it does in developer and CI environments.
    result = subprocess.run(args, cwd=root_dir / 'frontend', check=False)
    if result.returncode != 0:
        raise RuntimeError(f'浏览器巡检失败，退出码: {result.returncode}')
