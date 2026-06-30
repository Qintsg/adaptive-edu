#!/user/bin/env python
# -*- coding: UTF-8 -*-
'''
统一密码策略服务。
@Project : adaptive-edu
@File : password_policy.py
@Author : Qintsg
@Date : 2026-06-30 00:00
'''

from __future__ import annotations

import secrets
import string

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError

from users.models import User


PASSWORD_ERROR_PREFIX = "密码不符合安全策略"
TEMPORARY_PASSWORD_LENGTH = 14


def build_password_policy_error(password: object, *, user: User | None = None) -> str | None:
    """
    校验密码并返回用户可读错误。

    :param password: 待校验的原始密码。
    :param user: 与密码关联的用户，可用于相似度校验。
    :return: 通过时返回 None，否则返回错误文案。
    """
    if not isinstance(password, str) or not password:
        return "密码不能为空"
    try:
        validate_password(password, user=user)
    except ValidationError as error:
        messages = [str(message) for message in error.messages if str(message)]
        detail = "；".join(messages) if messages else "请使用更复杂的密码"
        return f"{PASSWORD_ERROR_PREFIX}: {detail}"
    return None


def set_validated_password(user: User, password: object) -> str | None:
    """
    校验并设置用户密码。

    :param user: 目标用户。
    :param password: 原始密码。
    :return: 通过时返回 None，否则返回错误文案。
    """
    error_message = build_password_policy_error(password, user=user)
    if error_message:
        return error_message
    user.set_password(str(password))
    return None


def generate_temporary_password(*, user: User | None = None, length: int = TEMPORARY_PASSWORD_LENGTH) -> str:
    """
    生成满足 Django 密码校验器的临时密码。

    :param user: 可选目标用户，用于规避用户属性相似度规则。
    :param length: 目标长度。
    :return: 可一次性展示给管理员的临时密码。
    """
    normalized_length = max(length, TEMPORARY_PASSWORD_LENGTH)
    required_chars = [
        secrets.choice(string.ascii_lowercase),
        secrets.choice(string.ascii_uppercase),
        secrets.choice(string.digits),
        secrets.choice("!@#$%^&*"),
    ]
    alphabet = string.ascii_letters + string.digits + "!@#$%^&*"
    for _ in range(50):
        chars = required_chars + [
            secrets.choice(alphabet)
            for _index in range(normalized_length - len(required_chars))
        ]
        secrets.SystemRandom().shuffle(chars)
        password = "".join(chars)
        if build_password_policy_error(password, user=user) is None:
            return password
    return secrets.token_urlsafe(normalized_length) + "A1!"


__all__ = [
    "build_password_policy_error",
    "generate_temporary_password",
    "set_validated_password",
]
