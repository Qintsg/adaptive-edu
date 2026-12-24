#!/user/bin/env python
# -*- coding: UTF-8 -*-
"""MEFKT v4 的逐层因果缓存：整窗和逐事件共享相同注意力语义。
@Project : adaptive-edu
@File : mefkt_v4_context.py
@Author : Qintsg
@Date : 2026-09-08
"""

import math

import torch
from torch import Tensor, nn
from mefkt_models import SequenceState


def _positions(indices: Tensor, dimension: int, dtype: torch.dtype) -> Tensor:
    """按累计有效事件序号生成位置编码，不因分窗或 padding 重置。"""
    frequencies = torch.exp(
        torch.arange(0, dimension, 2, device=indices.device).float()
        * (-math.log(10000.0) / dimension)
    )
    angles = indices.float().unsqueeze(-1) * frequencies
    encoding = torch.zeros((*indices.shape, dimension), device=indices.device)
    encoding[..., 0::2] = torch.sin(angles)
    encoding[..., 1::2] = torch.cos(angles[..., : dimension // 2])
    return encoding.to(dtype)


def _pack(values: Tensor, valid: Tensor, size: int) -> tuple[Tensor, Tensor]:
    """仅缓存最近 size 个有效层输入，padding 不挤占历史容量。"""
    packed = values.new_zeros(values.size(0), size, values.size(-1))
    mask = torch.zeros(values.size(0), size, device=values.device, dtype=torch.bool)
    for batch in range(values.size(0)):
        selected = values[batch, valid[batch]][-size:]
        packed[batch, : selected.size(0)] = selected
        mask[batch, : selected.size(0)] = True
    return packed, mask


def contextualize_stream(
    transformer: nn.TransformerEncoder,
    recurrent: Tensor,
    valid: Tensor,
    state: SequenceState,
    memory_size: int,
) -> tuple[Tensor, Tensor | None, Tensor | None]:
    """使用每层归一化输入缓存；每个 query 可见当前及前 memory_size 次有效事件。

    :param transformer: 既有 pre-norm Transformer 的参数，不重新编码旧缓存。
    :param recurrent: 当前窗口的作答后 GRU 状态 [B,L,D]。
    :param valid: 有效事件 [B,L]。
    :param state: v4 历史，memory 为 [B,layers,N,D]。
    :param memory_size: 每层保留的历史事件数，必须为正数。
    :returns: 当前上下文、逐层缓存、缓存有效位。
    """
    if recurrent.size(1) == 0:
        return recurrent, state.memory, state.memory_mask
    if not bool(valid.any()):
        return (
            state.context.unsqueeze(1).expand_as(recurrent),
            state.memory,
            state.memory_mask,
        )
    if memory_size < 1 or state.session_steps is None:
        raise ValueError("v4 Full 需要正 memory_size 和 session_steps")
    batch, length, dimension = recurrent.shape
    layers = len(transformer.layers)
    cache = state.memory
    old_mask = state.memory_mask
    if cache is None:
        cache = recurrent.new_zeros(batch, layers, 0, dimension)
        old_mask = torch.zeros(batch, 0, dtype=torch.bool, device=recurrent.device)
    elif cache.shape != (batch, layers, memory_size, dimension) or old_mask is None:
        raise ValueError("v4 Full 缓存结构不匹配；不能复用 v2/v3 在线状态")
    combined_valid = torch.cat([old_mask, valid], dim=1)
    ranks = combined_valid.long().cumsum(1)
    query_rank = ranks[:, old_mask.size(1) :]
    allowed = combined_valid.unsqueeze(1) & (
        ranks.unsqueeze(1) <= query_rank.unsqueeze(-1)
    )
    allowed = allowed & (ranks.unsqueeze(1) >= query_rank.unsqueeze(-1) - memory_size)
    # 无有效历史的 padding query 只看零哨兵，避免全 mask NaN。
    sentinel = ~allowed.any(-1, keepdim=True)
    attention_mask = ~torch.cat([allowed, sentinel], dim=-1)
    indices = state.session_steps.long().unsqueeze(-1) + valid.long().cumsum(1) - 1
    current = recurrent + _positions(indices.clamp_min(0), dimension, recurrent.dtype)
    next_caches: list[Tensor] = []
    next_mask = old_mask
    for index, layer in enumerate(transformer.layers):
        normalized = layer.norm1(current)
        keys = torch.cat([cache[:, index], normalized], dim=1)
        packed, next_mask = _pack(keys, combined_valid, memory_size)
        next_caches.append(packed)
        keys_with_sentinel = torch.cat(
            [keys, keys.new_zeros(batch, 1, dimension)], dim=1
        )
        mask = attention_mask.repeat_interleave(layer.self_attn.num_heads, dim=0)
        attended = layer.self_attn(
            normalized,
            keys_with_sentinel,
            keys_with_sentinel,
            attn_mask=mask,
            need_weights=False,
        )[0]
        current = current + layer.dropout1(attended)
        feedforward = layer.linear2(
            layer.dropout(layer.activation(layer.linear1(layer.norm2(current))))
        )
        current = (current + layer.dropout2(feedforward)) * valid.unsqueeze(-1)
    if transformer.norm is not None:
        current = transformer.norm(current)
    # 作答前预测使用上一步上下文；无效位置必须承接最近有效上下文。
    carried = state.context
    contexts: list[Tensor] = []
    for position in range(length):
        carried = torch.where(
            valid[:, position].unsqueeze(-1), current[:, position], carried
        )
        contexts.append(carried)
    return torch.stack(contexts, dim=1), torch.stack(next_caches, dim=1), next_mask
