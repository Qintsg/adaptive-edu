# 知识图谱驱动的个性化自适应学习系统

本项目是面向课程教学、学习诊断与个性化辅导的一体化 Web 平台。系统以知识图谱为课程结构底座，结合学习画像、MEFKT 知识追踪、GraphRAG 检索增强生成、在线测评与 AI 学习助手，为学生提供可追溯的学习路径、资源推荐、阶段反馈与问答支持，同时为教师和管理员提供课程、题库、班级、资源与账号治理能力。

## 项目元信息

| 项目 | 内容 |
| --- | --- |
| 开发者 | 饶弘玮，上海第二工业大学 25网工A2 |
| 单位 | 上海第二工业大学 / 计算机与信息工程学院 |
| 上海市大学生计算机应用能力大赛 | 2026 年第十八届，参赛编号 `20260235`，参赛组别 Web 网站设计，作品名称“知识图谱驱动的个性化自适应学习系统”，获 Web 网站设计二等奖 |
| 超星杯“AI+教育”创新应用大赛 | 上海第二工业大学 2026 年超星杯“AI+教育”创新应用大赛，赛道一：AI 赋能学生学业，作品名称“个性化自适应学习系统”，获 AI+学生全面成长二等奖 |
| 大学生创新创业训练计划 | 2026 年度大学生创新创业训练计划项目，项目编号 `2026-G12044-038`，创新训练项目，国家级，项目名称“智慧教育——基于知识图谱的个性化教学辅助平台” |

由上海市大学生创新创业训练计划项目 `2026-G12044-038` 资助。

Supported by the Shanghai Undergraduate Training Program on Innovation and Entrepreneurship (SUTPIE) grant `2026-G12044-038`.

## 核心能力

- 学生、教师、管理员三端统一 Web 应用，覆盖学习、教学与平台治理。
- 课程知识图谱可视化，支持知识点详情、关系查询、课程资源与学习状态联动。
- 个性化学习路径、任务学习、初始测评、阶段测试、在线作业草稿防丢失与反馈报告闭环。
- 学习画像、画像依据标注、资源推荐、课程问答、反馈报告历史/打印、图谱增强解释和 GraphRAG 证据召回。
- A3 多智能体个性化资源生成，支持画像对话、学习资源包、实时任务进度、证据追溯、路径绑定和反馈闭环。
- MEFKT 知识追踪与规则兜底并行，输出掌握度、薄弱点和学习建议。
- 基础测试数据、课程资产导入、API 回归和浏览器巡检覆盖开发与验收场景。

## 技术架构

- 前端：`frontend/`
  - Vue 3、Vite、TypeScript、Pinia、Vue Router。
  - Naive UI + Fluent 2 风格组件体系。
  - ECharts 用于知识图谱、画像和统计可视化，图表入口统一走按需注册的 `useEChart`。
- 后端：`backend/`
  - Python 3.12、Django、Django REST Framework、Channels。
  - PostgreSQL 保存用户、课程、题目、学习记录、测评、任务与日志等事务数据。
  - Neo4j 保存知识点、概念、依赖、先修和路径推理等图结构数据；未配置或服务不可用时知识图谱与 GraphRAG 图增强接口会直接报错，课程创建导入归档和课程删除的外部图谱清理也会中止，GraphRAG 向量集合、图投影或 LangChain Agent 工具证据缺失时不会退化为纯语义、纯向量、课程元数据或通用 LLM 回答。
  - 学生端课程图谱结构按课程缓存 10 分钟，缓存命中仍会先校验 Neo4j 当前可用；Neo4j 故障时不使用缓存伪装成功结果。
  - Django cache 后端显式配置，默认 `filebased` + `backend/runtime_logs/cache`，可通过 `.env` 切换 `locmem` 或 `redis`。
  - 课程资源文件通过 `/api/resources/{resource_id}/download` 二次授权下载，生产默认不直接公开 `MEDIA_ROOT`。
  - 学生端 AI 长任务默认进入后台线程队列，HTTP 创建任务返回 202 后通过任务查询或 WebSocket 事件恢复结果。
  - Qdrant、Neo4j GraphRAG、LangChain、DeepSeek V4 与统一 OpenAI 兼容端点支撑 AI 能力。
  - `backend/platform_ai` 汇聚 RAG、LLM、KT、搜索与 Agent 边界实现。
- 文档与契约：`docs/`
  - API 契约源以 `docs/openapi/openapi.yaml` 为准，`docs/api.yaml` 为 Redocly CLI 打包产物。
  - 使用说明、OpenAPI 契约、API 端点测试报告、变更记录和项目材料集中维护。

## 快速启动

### 后端

首次运行前基于 `backend/.env.example` 创建 `backend/.env`，填写 PostgreSQL、Neo4j、LLM、GraphRAG、KT 和 Django 配置。Neo4j 是知识图谱强依赖，运行时不会提供隐式 localhost/password 默认连接；必须确保三项连接配置齐全、可连通并已构建课程 GraphRAG 产物后，再使用图谱、GraphRAG、课程资产导入和课程删除链路。

密码策略、缓存后端、媒体文件暴露开关和 AI 长任务执行模式均有 `.env.example` 示例；默认密码策略至少 8 位并要求大写字母和数字，默认 `CACHE_BACKEND=filebased`、`SERVE_MEDIA_FILES=False`、`AI_TASK_EXECUTION_MODE=background`。

```bash
cd backend
uv sync
uv run python manage.py migrate
uv run python manage.py runserver 127.0.0.1:8000
```

后端依赖由 `backend/pyproject.toml` 与 `backend/uv.lock` 锁定。需要严格复现锁文件时使用：

```bash
cd backend
uv sync --frozen
```

### 前端

```bash
cd frontend
npm install
npm run dev
```

默认开发地址：

- 前端：`http://127.0.0.1:3000`
- 后端：`http://127.0.0.1:8000`
- Swagger：`http://127.0.0.1:8000/api/docs/`
- ReDoc：`http://127.0.0.1:8000/api/redoc/`
- OpenAPI Schema：`http://127.0.0.1:8000/api/schema/`

运行态 OpenAPI / Swagger 仅用于调试浏览；接口契约源以 `docs/openapi/openapi.yaml` 和 Redocly 校验 / 打包结果为准。

本地开发默认通过 `frontend/vite.config.ts` 将 `/api`、`/media`、`/static`、`/ws` 代理到 `127.0.0.1:8000`，不需要额外配置 Nginx、Caddy 或其他反向代理。需要临时联调远端后端时设置 `VITE_DEV_BACKEND_ORIGIN`；需要切换开发端口时设置 `VITE_DEV_PORT`；生产包需要直连其他后端入口时设置 `VITE_BACKEND_ORIGIN` 后重新构建。

生产静态托管时，`/assets/` 下带 hash 的构建文件可配置长期 `Cache-Control: public, max-age=31536000, immutable`；`index.html`、`404.html` 与 `_redirects` 不应长期缓存，发布后需要让浏览器及时拿到新入口。

## 常用命令

### 后端验证

```bash
cd backend
uv run python manage.py check
uv run python manage.py makemigrations --check --dry-run
uv run python tools.py db-check
uv run python tools.py django-check
uv run python scripts/profile_p7_4_queries.py
```

### 前端验证

```bash
cd frontend
npm run lint
npm run test
npm run typecheck
npm run build
```

### 测试数据、课程资产与浏览器巡检

```bash
cd backend
uv run python tools.py create-test-data
uv run python tools.py bootstrap-course-assets --course-name "大数据技术与应用"
uv run python tools.py browser-audit --scenario audit --frontend-url http://127.0.0.1:3000 --api-base-url http://127.0.0.1:8000
uv run python tools.py browser-audit --scenario audit --theme dark --viewport mobile --frontend-url http://127.0.0.1:3000 --api-base-url http://127.0.0.1:8000
```

## 目录结构

```text
backend/   Django + DRF + Channels + GraphRAG + MEFKT + LLM 服务
frontend/  Vue 3 + Vite + TypeScript + Fluent 2 风格界面
docs/      使用说明、OpenAPI 契约、变更记录与项目材料
```

## 文档导航

- `docs/README.md`：文档总览和推荐阅读顺序。
- `docs/a3/README.md`：A3 参赛专题文档入口、交付清单和验收顺序。
- `docs/使用说明.md`：学生、教师、管理员三端使用路径。
- `docs/openapi/openapi.yaml`：模块化 OpenAPI 契约源文件。
- `docs/api.yaml`：Redocly CLI 打包后的单文件 OpenAPI 产物。
- `docs/API端点测试报告.md`：基于本地后端和样例库生成的 OpenAPI 端点逐项 HTTP 巡检报告。
- `docs/CHANGELOG.md`：项目变更记录。
- `LICENSE`：Academic Free License version 3.0（AFL-3.0）。

## 维护边界

- 运行配置、密钥、缓存、依赖目录、Playwright 产物和本地代理状态不进入版本库。
- 后端依赖以 `backend/pyproject.toml` 与 `backend/uv.lock` 为准，不再维护 `requirements.txt`。
- 前端依赖以 `frontend/package.json` 与 `frontend/package-lock.json` 为准，`node_modules/` 仅本地生成。
- API 契约源以 `docs/openapi/openapi.yaml` 为准；接口变化后优先更新 `docs/openapi/`，再打包生成 `docs/api.yaml` 并同步相关说明和 `docs/CHANGELOG.md`。
- 涉及 RAG / KT / KG / LLM / Agent、数据库结构、配置、部署或关键交互的改动必须同步文档并完成验证。

## 许可证

本项目源代码版权归 Qintsg(饶弘玮) 所有，使用 Academic Free License version 3.0（AFL-3.0）授权，详见 `LICENSE`。

Licensed under the Academic Free License version 3.0.

除非另有明确声明，课程资源、论文、演示素材、媒体文件、数据集和第三方素材不随源代码许可证自动授权；使用这些非代码资产时应分别确认其权利来源与授权范围。

Copyright (c) 2026 Qintsg(饶弘玮)
