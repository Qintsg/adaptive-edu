#!/user/bin/env python
# -*- coding: UTF-8 -*-
'''
CSV 导出安全工具。
@Project : adaptive-edu
@File : csv_utils.py
@Author : Qintsg
@Date : 2026-06-17
'''

from __future__ import annotations


DANGEROUS_CSV_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def safe_csv_cell(value: object) -> object:
    """
    中和可能被表格软件当作公式执行的 CSV 单元格。

    :param value: 原始单元格值。
    :return: 安全写入 CSV 的值。
    """
    if not isinstance(value, str):
        return value
    if value.startswith(DANGEROUS_CSV_PREFIXES):
        return f"'{value}"
    return value


def safe_csv_row(values: list[object]) -> list[object]:
    """
    中和一整行 CSV 单元格。

    :param values: 原始行数据。
    :return: 安全行数据。
    """
    return [safe_csv_cell(value) for value in values]
