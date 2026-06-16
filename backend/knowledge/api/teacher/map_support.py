"""教师端知识图谱视图辅助工具。"""
from __future__ import annotations

import json
from typing import Any

from django.db import transaction

from knowledge.models import KnowledgePoint, KnowledgeRelation

ALLOWED_RELATION_TYPES = {choice[0] for choice in KnowledgeRelation.RELATION_TYPES}


def normalize_relation_type(raw_value: Any) -> str:
    """收敛关系类型。

    :param raw_value: 原始关系类型。
    :returns: 关系类型。
    """
    relation_type = str(raw_value or "prerequisite").strip() or "prerequisite"
    return "includes" if relation_type == "part_of" else relation_type


def build_node_alias_lookup(nodes: list[dict[str, Any]]) -> dict[str, str]:
    """构建导入节点别名到规范 ID 的映射。

    :param nodes: 待导入节点。
    :returns: 别名映射。
    """
    node_alias_lookup: dict[str, str] = {}
    for index, node in enumerate(nodes):
        if not isinstance(node, dict):
            continue
        canonical_id = str(node.get("id", node.get("point_id", index))).strip()
        point_name = str(node.get("name", node.get("point_name", f"知识点{index + 1}"))).strip()
        for alias in {
            canonical_id,
            str(node.get("point_id", "")).strip(),
            str(node.get("id", "")).strip(),
            point_name,
            str(node.get("point_name", "")).strip(),
            str(node.get("name", "")).strip(),
        }:
            if alias:
                node_alias_lookup[alias] = canonical_id
    return node_alias_lookup


def normalize_import_relation_edge(
    edge: dict[str, Any],
    node_alias_lookup: dict[str, str],
) -> dict[str, str]:
    """统一收敛导入关系端点和类型。

    :param edge: 原始关系。
    :param node_alias_lookup: 节点别名映射。
    :returns: 标准关系字段。
    """
    raw_source = next(
        (
            edge.get(key)
            for key in ("source", "source_id", "from_point_id", "from_point_name", "pre_point_id", "pre_point_name")
            if edge.get(key) not in (None, "")
        ),
        "",
    )
    raw_target = next(
        (
            edge.get(key)
            for key in ("target", "target_id", "to_point_id", "to_point_name", "post_point_id", "post_point_name")
            if edge.get(key) not in (None, "")
        ),
        "",
    )
    source = str(raw_source).strip()
    target = str(raw_target).strip()
    return {
        "source": node_alias_lookup.get(source, source),
        "target": node_alias_lookup.get(target, target),
        "relation": normalize_relation_type(edge.get("relation", edge.get("relation_type", edge.get("label")))),
    }


def normalize_import_relation_edges(
    edges: list[dict[str, Any]],
    nodes: list[dict[str, Any]],
) -> list[dict[str, str]]:
    """批量收敛导入关系。

    :param edges: 原始关系列表。
    :param nodes: 原始节点列表。
    :returns: 标准关系列表。
    """
    node_alias_lookup = build_node_alias_lookup(nodes)
    return [
        normalize_import_relation_edge(edge, node_alias_lookup)
        for edge in edges
        if isinstance(edge, dict)
    ]


def update_existing_graph_nodes(*, course_id: int, nodes: list[dict[str, Any]]) -> None:
    """根据前端提交节点更新现有知识点。"""
    existing_points = {
        str(getattr(point, "id", point.pk)): point
        for point in KnowledgePoint.objects.filter(course_id=course_id)
    }
    existing_ids = set(existing_points)
    submitted_ids: set[str] = set()

    for node in nodes:
        node_id = str(node.get("id", ""))
        name = str(node.get("name", node.get("point_name", "")))[:200]
        if node_id not in existing_ids:
            continue
        point = existing_points[node_id]
        if point.name != name:
            point.name = name
            point.description = str(node.get("description", ""))[:1000]
            point.save(update_fields=["name", "description"])
        submitted_ids.add(node_id)

    removed_ids = existing_ids - submitted_ids
    if removed_ids:
        KnowledgePoint.objects.filter(pk__in=removed_ids, course_id=course_id).delete()


def rebuild_graph_relations(*, course_id: int, edges: list[dict[str, Any]]) -> None:
    """按前端提交关系重建课程知识点边。"""
    KnowledgeRelation.objects.filter(course_id=course_id).delete()
    point_map = {
        str(getattr(point, "id", point.pk)): point
        for point in KnowledgePoint.objects.filter(course_id=course_id)
    }
    for edge in edges:
        source = str(edge.get("source", edge.get("source_id", ""))).strip()
        target = str(edge.get("target", edge.get("target_id", ""))).strip()
        relation_type = normalize_relation_type(edge.get("relation", edge.get("relation_type", edge.get("label"))))
        if source not in point_map or target not in point_map or source == target:
            continue
        KnowledgeRelation.objects.get_or_create(
            course_id=course_id,
            pre_point=point_map[source],
            post_point=point_map[target],
            defaults={"relation_type": relation_type},
        )


def validate_graph_relation_edges(
    *,
    course_id: int,
    edges: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """校验整图保存提交的关系。

    :param course_id: 课程 ID。
    :param edges: 前端提交的关系列表。
    :returns: 错误列表。
    """
    point_ids = {
        str(point_id)
        for point_id in KnowledgePoint.objects.filter(course_id=course_id).values_list("id", flat=True)
    }
    row_errors: list[dict[str, Any]] = []
    prerequisite_edges: list[tuple[str, str, int]] = []

    for index, edge in enumerate(edges):
        if not isinstance(edge, dict):
            row_errors.append({
                "row_no": index + 1,
                "scope": "relation",
                "message": "关系格式无效",
            })
            continue
        source = str(edge.get("source", edge.get("source_id", ""))).strip()
        target = str(edge.get("target", edge.get("target_id", ""))).strip()
        relation_type = normalize_relation_type(edge.get("relation", edge.get("relation_type", edge.get("label"))))
        if relation_type not in ALLOWED_RELATION_TYPES:
            row_errors.append({
                "row_no": index + 1,
                "scope": "relation",
                "message": f"不支持的关系类型：{relation_type}",
            })
        if source not in point_ids or target not in point_ids:
            row_errors.append({
                "row_no": index + 1,
                "scope": "relation",
                "message": "关系端点必须引用当前课程知识点",
            })
            continue
        if source == target:
            row_errors.append({
                "row_no": index + 1,
                "scope": "relation",
                "message": "不能创建自引用关系",
            })
            continue
        if relation_type == "prerequisite":
            prerequisite_edges.append((source, target, index + 1))

    row_errors.extend(build_prerequisite_cycle_errors(
        course_id=course_id,
        prerequisite_edges=prerequisite_edges,
        include_existing=False,
    ))
    return row_errors


def parse_imported_knowledge_map(
    file,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], dict[str, Any]]:
    """解析教师上传的 JSON 或 Excel 知识图谱文件。

    :param file: 上传的文件对象。
    :returns: 节点、关系与预览摘要。
    """
    file_ext = file.name.lower().split(".")[-1] if "." in file.name else ""
    if file_ext == "json":
        content = file.read().decode("utf-8")
        payload = json.loads(content)
        nodes, edges = normalize_import_payload(payload)
        normalized_edges = normalize_import_relation_edges(edges, nodes)
        return nodes, normalized_edges, build_import_preview(file.name, nodes, normalized_edges)

    import pandas as pd

    if file_ext == "csv":
        dataframe = pd.read_csv(file)
    else:
        dataframe = pd.read_excel(file, sheet_name=0)
    nodes: list[dict[str, Any]] = []
    edges: list[dict[str, Any]] = []
    for index, row in dataframe.iterrows():
        node = {
            "id": str(index),
            "name": str(row.get("知识点名称", row.get("name", f"知识点{index}"))),
            "description": str(row.get("描述", row.get("description", ""))),
            "chapter": str(row.get("章节", row.get("chapter", ""))),
            "point_type": str(row.get("类型", row.get("point_type", "knowledge"))),
            "level": row.get("层级", row.get("level", 1)),
            "tags": str(row.get("标签", row.get("tags", ""))),
            "cognitive_dimension": str(row.get("认知维度", row.get("cognitive_dimension", ""))),
            "category": str(row.get("分类", row.get("category", ""))),
            "teaching_goal": str(row.get("教学目标", row.get("teaching_goal", ""))),
        }
        nodes.append(node)
        prerequisites = row.get("先修知识点", row.get("prerequisites", ""))
        if prerequisites and str(prerequisites) != "nan":
            for prerequisite_name in str(prerequisites).split(","):
                prerequisite_name = prerequisite_name.strip()
                if prerequisite_name:
                    edges.append({
                        "source": prerequisite_name,
                        "target": node["name"],
                        "relation": "prerequisite",
                    })
    normalized_edges = normalize_import_relation_edges(edges, nodes)
    return nodes, normalized_edges, build_import_preview(file.name, nodes, normalized_edges)


def persist_imported_knowledge_map(
    *,
    course_id: int,
    nodes: list[dict[str, Any]],
    edges: list[dict[str, Any]],
) -> tuple[int, int]:
    """写入教师端导入的知识图谱节点和关系。"""
    id_map: dict[str, int] = {}
    with transaction.atomic():
        for index, node in enumerate(nodes):
            if not isinstance(node, dict):
                continue
            name = str(node.get("name", node.get("point_name", f"知识点{index}")))[:200]
            point = KnowledgePoint.objects.create(
                course_id=course_id,
                name=name,
                description=str(node.get("description", ""))[:1000],
                chapter=str(node.get("chapter", ""))[:100],
                point_type=str(node.get("point_type", node.get("type", "knowledge"))),
                level=_normalize_int(node.get("level"), 1),
                tags=str(node.get("tags", ""))[:200] or None,
                cognitive_dimension=str(node.get("cognitive_dimension", ""))[:50] or None,
                category=str(node.get("category", ""))[:50] or None,
                teaching_goal=str(node.get("teaching_goal", ""))[:200] or None,
                order=index,
                is_published=_normalize_bool(node.get("is_published"), True),
            )
            point_id = getattr(point, "id", None) or getattr(point, "pk", None)
            id_map[str(node.get("id", str(index)))] = point_id
            id_map[name] = point_id

        created_edges = 0
        normalized_edges = normalize_import_relation_edges(edges, nodes)
        for edge in normalized_edges:
            if not isinstance(edge, dict):
                continue
            source_id = id_map.get(str(edge.get("source")))
            target_id = id_map.get(str(edge.get("target")))
            if source_id and target_id:
                _, created = KnowledgeRelation.objects.get_or_create(
                    course_id=course_id,
                    pre_point_id=source_id,
                    post_point_id=target_id,
                    defaults={"relation_type": normalize_relation_type(edge.get("relation"))},
                )
                if created:
                    created_edges += 1
    return len(nodes), created_edges


def build_import_confirmation_preview(
    *,
    course_id: int,
    nodes: list[dict[str, Any]],
    edges: list[dict[str, Any]],
) -> dict[str, Any]:
    """构建导入确认前的预览信息。

    :param course_id: 课程 ID。
    :param nodes: 待导入节点。
    :param edges: 待导入关系。
    :returns: 预览与影响统计。
    """
    existing_points = {
        str(getattr(point, "id", point.pk)): point
        for point in KnowledgePoint.objects.filter(course_id=course_id)
    }
    existing_names = {
        point.name.strip()
        for point in existing_points.values()
        if str(point.name).strip()
    }
    incoming_names = {
        str(node.get("name", node.get("point_name", ""))).strip()
        for node in nodes
        if isinstance(node, dict)
    }
    duplicate_names = sorted(name for name in incoming_names if name and name in existing_names)
    row_errors = build_import_validation_errors(
        course_id=course_id,
        nodes=nodes,
        edges=edges,
    )
    impact_summary = {
        "question_count": 0,
        "resource_count": 0,
        "path_node_count": 0,
        "prerequisite_relation_count": 0,
        "dependent_relation_count": 0,
        "mastery_count": 0,
    }
    preview = build_import_preview("upload", nodes, edges)
    preview["duplicate_names"] = duplicate_names
    preview["row_errors"] = row_errors
    preview["impact_summary"] = impact_summary
    preview["confirm_required"] = bool(nodes)
    preview["can_confirm"] = bool(nodes) and not row_errors
    return preview


def build_import_validation_errors(
    *,
    course_id: int,
    nodes: list[dict[str, Any]],
    edges: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """构建导入文件的逐行校验错误。

    :param course_id: 课程 ID。
    :param nodes: 待导入节点。
    :param edges: 待导入关系。
    :returns: 错误列表。
    """
    row_errors: list[dict[str, Any]] = []
    node_names: set[str] = set()
    node_alias_lookup = build_node_alias_lookup(nodes)

    for index, node in enumerate(nodes):
        if not isinstance(node, dict):
            row_errors.append({
                "row_no": index + 1,
                "scope": "node",
                "message": "知识点行格式无效",
            })
            continue
        node_id = str(node.get("id", node.get("point_id", index))).strip()
        point_name = str(node.get("name", node.get("point_name", ""))).strip()
        if not point_name:
            row_errors.append({
                "row_no": index + 1,
                "scope": "node",
                "message": "知识点名称不能为空",
            })
        if point_name and point_name in node_names:
            row_errors.append({
                "row_no": index + 1,
                "scope": "node",
                "message": f"导入文件内存在重复知识点：{point_name}",
            })
        node_names.add(point_name)

    prerequisite_edges: list[tuple[str, str, int]] = []
    valid_node_ids = set(node_alias_lookup.values())
    for index, edge in enumerate(edges):
        if not isinstance(edge, dict):
            row_errors.append({
                "row_no": index + 1,
                "scope": "relation",
                "message": "关系行格式无效",
            })
            continue
        normalized_edge = normalize_import_relation_edge(edge, node_alias_lookup)
        source_id = normalized_edge["source"]
        target_id = normalized_edge["target"]
        relation_type = normalized_edge["relation"]
        if relation_type not in ALLOWED_RELATION_TYPES:
            row_errors.append({
                "row_no": index + 1,
                "scope": "relation",
                "message": f"不支持的关系类型：{relation_type}",
            })
        if not source_id or not target_id or source_id not in valid_node_ids or target_id not in valid_node_ids:
            row_errors.append({
                "row_no": index + 1,
                "scope": "relation",
                "message": "关系端点必须引用导入文件中的知识点",
            })
            continue
        if source_id == target_id:
            row_errors.append({
                "row_no": index + 1,
                "scope": "relation",
                "message": "不能创建自引用关系",
            })
            continue
        if relation_type == "prerequisite":
            prerequisite_edges.append((source_id, target_id, index + 1))

    row_errors.extend(build_prerequisite_cycle_errors(
        course_id=course_id,
        prerequisite_edges=prerequisite_edges,
        include_existing=False,
    ))
    return row_errors


def build_prerequisite_cycle_errors(
    *,
    course_id: int,
    prerequisite_edges: list[tuple[str, str, int]],
    include_existing: bool = True,
) -> list[dict[str, Any]]:
    """检测导入先修关系是否形成环。

    :param course_id: 课程 ID。
    :param prerequisite_edges: 待导入先修边。
    :param include_existing: 是否把现有先修关系纳入检测。
    :returns: 环路错误。
    """
    adjacency: dict[str, set[str]] = {}
    if include_existing:
        existing_edges = KnowledgeRelation.objects.filter(
            course_id=course_id,
            relation_type="prerequisite",
        ).values_list("pre_point_id", "post_point_id")
        for source_id, target_id in existing_edges:
            adjacency.setdefault(str(source_id), set()).add(str(target_id))

    row_errors: list[dict[str, Any]] = []
    for source_id, target_id, row_no in prerequisite_edges:
        if _has_path(adjacency, target_id, source_id):
            row_errors.append({
                "row_no": row_no,
                "scope": "relation",
                "message": "先修关系不能形成环路",
            })
            continue
        adjacency.setdefault(source_id, set()).add(target_id)
    return row_errors


def _has_path(adjacency: dict[str, set[str]], start_id: str, target_id: str) -> bool:
    """判断有向图中是否存在路径。

    :param adjacency: 邻接表。
    :param start_id: 起点 ID。
    :param target_id: 目标 ID。
    :returns: 存在路径时返回 True。
    """
    stack = [start_id]
    visited: set[str] = set()
    while stack:
        current_id = stack.pop()
        if current_id == target_id:
            return True
        if current_id in visited:
            continue
        visited.add(current_id)
        stack.extend(adjacency.get(current_id, set()))
    return False


def normalize_import_payload(payload: dict[str, Any]) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """收敛知识图谱导入 JSON 结构。

    :param payload: 解析后的 JSON 对象。
    :returns: 节点与关系列表。
    """
    raw_nodes = payload.get("nodes") or payload.get("knowledge_points") or []
    raw_edges = payload.get("edges") or payload.get("relations") or []
    nodes = [node for node in raw_nodes if isinstance(node, dict)]
    edges = [edge for edge in raw_edges if isinstance(edge, dict)]
    return nodes, edges


def build_import_preview(
    source_name: str,
    nodes: list[dict[str, Any]],
    edges: list[dict[str, Any]],
) -> dict[str, Any]:
    """构建知识图谱导入预览摘要。

    :param source_name: 文件名。
    :param nodes: 节点列表。
    :param edges: 关系列表。
    :returns: 预览数据。
    """
    chapter_names = sorted({
        str(node.get("chapter", "")).strip() or "未分类"
        for node in nodes
        if isinstance(node, dict)
    })
    relation_types = sorted({
        str(edge.get("relation", edge.get("relation_type", "prerequisite"))).strip() or "prerequisite"
        for edge in edges
        if isinstance(edge, dict)
    })
    preview_rows = build_import_preview_rows(nodes, edges)
    return {
        "source_name": source_name,
        "node_count": len(nodes),
        "edge_count": len(edges),
        "chapter_count": len(chapter_names),
        "relation_types": relation_types,
        "point_sample": [
            str(node.get("name", node.get("point_name", ""))).strip()
            for node in nodes[:5]
            if isinstance(node, dict) and str(node.get("name", node.get("point_name", ""))).strip()
        ],
        "preview_rows": preview_rows,
    }


def build_import_preview_rows(
    nodes: list[dict[str, Any]],
    edges: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """构建导入预览表格行。

    :param nodes: 节点列表。
    :param edges: 关系列表。
    :returns: 预览行。
    """
    node_alias_lookup = build_node_alias_lookup(nodes)
    node_name_lookup: dict[str, str] = {}
    for index, node in enumerate(nodes):
        if not isinstance(node, dict):
            continue
        canonical_id = str(node.get("id", node.get("point_id", index))).strip()
        point_name = str(node.get("name", node.get("point_name", f"知识点{index + 1}"))).strip()
        if canonical_id:
            node_name_lookup[canonical_id] = point_name

    outgoing_counts: dict[str, int] = {}
    incoming_counts: dict[str, int] = {}
    for edge in edges:
        if not isinstance(edge, dict):
            continue
        normalized_edge = normalize_import_relation_edge(edge, node_alias_lookup)
        source_key = normalized_edge["source"]
        target_key = normalized_edge["target"]
        if source_key:
            outgoing_counts[source_key] = outgoing_counts.get(source_key, 0) + 1
        if target_key:
            incoming_counts[target_key] = incoming_counts.get(target_key, 0) + 1

    preview_rows: list[dict[str, Any]] = []
    for index, node in enumerate(nodes):
        if not isinstance(node, dict):
            continue
        node_id = str(node.get("id", node.get("point_id", index))).strip()
        point_name = str(node.get("name", node.get("point_name", f"知识点{index + 1}"))).strip()
        related_types = sorted({
            normalize_import_relation_edge(edge, node_alias_lookup)["relation"]
            for edge in edges
            if isinstance(edge, dict)
            and (
                normalize_import_relation_edge(edge, node_alias_lookup)["source"] == node_id
                or normalize_import_relation_edge(edge, node_alias_lookup)["target"] == node_id
            )
        })
        preview_rows.append(
            {
                "row_no": index + 1,
                "point_id": node_id,
                "point_name": point_name,
                "chapter": str(node.get("chapter", "")).strip() or "未分类",
                "description": str(node.get("description", "")).strip(),
                "incoming_relations": incoming_counts.get(node_id, 0),
                "outgoing_relations": outgoing_counts.get(node_id, 0),
                "relation_types": "，".join(related_types) if related_types else "prerequisite",
            }
        )
    return preview_rows


def _normalize_int(raw_value: object, default: int) -> int:
    """将未知值收敛为整数。

    :param raw_value: 原始值。
    :param default: 默认值。
    :returns: 整数值。
    """
    try:
        return int(raw_value)
    except (TypeError, ValueError):
        return default


def _normalize_bool(raw_value: object, default: bool) -> bool:
    """将未知值收敛为布尔值。

    :param raw_value: 原始值。
    :param default: 默认值。
    :returns: 布尔值。
    """
    if isinstance(raw_value, bool):
        return raw_value
    if raw_value in (None, ""):
        return default
    if isinstance(raw_value, (int, float)):
        return bool(raw_value)
    normalized = str(raw_value).strip().lower()
    if normalized in {"1", "true", "yes", "on", "published"}:
        return True
    if normalized in {"0", "false", "no", "off", "draft"}:
        return False
    return default
