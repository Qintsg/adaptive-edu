#!/user/bin/env python
# -*- coding: UTF-8 -*-
'''
统一密码字符策略校验器。
@Project : adaptive-edu
@File : password_validators.py
@Author : Qintsg
@Date : 2026-06-30 00:00
'''

from __future__ import annotations

import re

from django.conf import settings
from django.core.exceptions import ValidationError


class CharacterClassPasswordValidator:
    """按 settings 中的统一密码策略校验字符类别。"""

    def validate(self, password: str, user: object | None = None) -> None:
        """
        校验密码是否满足大小写、数字与特殊字符要求。

        :param password: 原始密码。
        :param user: Django 密码校验器兼容参数，本校验器不读取。
        :return: None。
        :raises ValidationError: 密码不满足字符类别要求。
        """
        del user
        errors: list[str] = []
        if getattr(settings, "PASSWORD_REQUIRE_UPPERCASE", True) and not re.search(r"[A-Z]", password):
            errors.append("密码必须包含至少一个大写字母")
        if getattr(settings, "PASSWORD_REQUIRE_NUMBERS", True) and not re.search(r"\d", password):
            errors.append("密码必须包含至少一个数字")
        if getattr(settings, "PASSWORD_REQUIRE_SPECIAL", False) and not re.search(r"[^A-Za-z0-9]", password):
            errors.append("密码必须包含至少一个特殊字符")
        if errors:
            raise ValidationError(errors)

    def get_help_text(self) -> str:
        """
        返回密码策略提示文案。

        :return: 用户可读的密码策略说明。
        """
        requirements = []
        if getattr(settings, "PASSWORD_REQUIRE_UPPERCASE", True):
            requirements.append("大写字母")
        if getattr(settings, "PASSWORD_REQUIRE_NUMBERS", True):
            requirements.append("数字")
        if getattr(settings, "PASSWORD_REQUIRE_SPECIAL", False):
            requirements.append("特殊字符")
        if not requirements:
            return "密码需满足系统统一安全策略。"
        return "密码需包含" + "、".join(requirements) + "。"


__all__ = ["CharacterClassPasswordValidator"]
