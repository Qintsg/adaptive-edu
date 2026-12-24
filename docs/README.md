# 知识图谱驱动的个性化自适应学习系统文档总览

> 最后更新：2026-06-30

本文档目录面向开发、验收、接口契约维护和项目材料归档。文档内容以当前仓库真实实现为准，API 契约源文件统一维护在 `docs/openapi/openapi.yaml`，`docs/api.yaml` 为 Redocly CLI 打包后的单文件产物。

## 推荐阅读顺序

1. `使用说明.md`：学生、教师、管理员三端页面、主要业务流程和常用命令。
2. `a3/README.md`：A3 参赛专题文档入口、交付清单、PRD、架构、演示和验收矩阵。
3. `openapi/openapi.yaml`：模块化 OpenAPI 契约入口；`api.yaml` 为打包产物。
4. `API端点测试报告.md`：基于真实 HTTP 请求的 OpenAPI 端点巡检结果。
5. `CHANGELOG.md`：项目变更记录。

## 文档索引

- `README.md`：当前文档总导航。
- `a3/README.md`：A3 参赛专题文档总览，覆盖 PRD、架构、多智能体、数据、API、部署、演示、验收和合规说明。
- `使用说明.md`：三端页面、典型流程和常用接口入口。
- `openapi/openapi.yaml`：模块化 OpenAPI 描述文件和接口契约源，入口显式映射真实 URL 到模块化路径项 `$ref`。
- `api.yaml`：由 Redocly CLI 从 `docs/openapi/openapi.yaml` 打包生成的单文件 OpenAPI 描述。
- `API端点测试报告.md`：逐 operation 记录本地后端 HTTP 巡检状态、请求上下文、响应摘要和问题分类。
- `CHANGELOG.md`：项目变更记录。
- `../LICENSE`：Academic Free License version 3.0（AFL-3.0）。

## 项目与参赛信息

- 开发者：饶弘玮，上海第二工业大学 25网工A2。
- 单位：上海第二工业大学 / 计算机与信息工程学院。
- 2026 年第十八届上海市大学生计算机应用能力大赛参赛作品，参赛编号 `20260235`，参赛组别 Web 网站设计，作品名称“知识图谱驱动的个性化自适应学习系统”，获 Web 网站设计二等奖。
- 上海第二工业大学 2026 年超星杯“AI+教育”创新应用大赛，参赛类别为赛道一：AI 赋能学生学业，作品名称“个性化自适应学习系统”，获 AI+学生全面成长二等奖。
- 2026 年度大学生创新创业训练计划项目，项目编号 `2026-G12044-038`，项目类型为创新训练项目，项目名称“智慧教育——基于知识图谱的个性化教学辅助平台”，项目级别为国家级。
- 本项目由上海市大学生创新创业训练计划项目 `2026-G12044-038` 资助。

## 当前实现的关键事实

- 后端默认从 `backend/.env` 读取运行配置，配置模板为 `backend/.env.example`。
- 密码策略统一走 Django `AUTH_PASSWORD_VALIDATORS`：默认至少 8 位，要求大写字母和数字，是否要求特殊字符由 `PASSWORD_REQUIRE_SPECIAL` / `backend/config.ini` 控制；注册、改密、忘记密码、管理员创建 / 导入 / 重置用户均复用同一策略。
- 缓存后端显式配置为 `CACHE_BACKEND=filebased`，默认目录 `backend/runtime_logs/cache`；可切换 `locmem` 或 `redis`，避免生产多进程场景继续隐式使用本地内存缓存。
- 后端依赖由 `backend/pyproject.toml` 与 `backend/uv.lock` 管理，使用 `uv sync` 创建或更新 `backend/.venv`。
- 前端本地开发默认通过 `frontend/vite.config.ts` 代理 `/api`、`/media`、`/static`、`/ws` 到 `http://127.0.0.1:8000`，并监听 `0.0.0.0:3000`。
- 前端生产构建默认走同域 `/api`、`/media`、`/static`、`/ws`；确需直连其他后端入口时使用 `VITE_BACKEND_ORIGIN` 后重新构建。
- 前端生产构建的 `/assets/` hash 文件可在静态托管层配置长期强缓存；`index.html`、`404.html` 与 `_redirects` 保持短缓存或不缓存，避免发布后入口文件滞留。
- 默认 LLM 使用 DeepSeek V4 调用策略，按任务在 `deepseek-v4-pro` 与 `deepseek-v4-flash` 间选择；`.env` 只配置统一 OpenAI 兼容网关 `LLM_API_KEY`、可选 `LLM_BASE_URL` 和 `LLM_LOW_REASONING_MODE`；思考模式与深度由代码按画像、路径、反馈、KT、Agent、GraphRAG、聊天等调用类型规划。
- API 契约源以 `docs/openapi/openapi.yaml` 为准，路径项按业务模块拆分在 `docs/openapi/paths/`，通用参数与响应分别汇总到 `docs/openapi/components/parameters.yaml` 和 `docs/openapi/components/responses.yaml`；`docs/api.yaml` 为打包产物，后端运行态 Schema 地址为 `http://127.0.0.1:8000/api/schema/`。
- 运行态 OpenAPI / Swagger 只用于调试浏览，不参与 Django deploy check；接口契约变更以 `docs/openapi/` + Redocly lint / bundle 为准。
- 课程资源文件不再把 `Resource.file.url` 直接暴露给前端；学生、教师和学习路径接口返回 `/api/resources/{resource_id}/download`，下载时会按管理员、课程教师管理权或学生选课关系做二次授权。正式环境默认不直接公开 `MEDIA_ROOT`，需要临时本地演示时才开启 `SERVE_MEDIA_FILES=True`。
- GraphRAG 课程索引默认位于 `backend/runtime_logs/rag/course_{course_id}.json`。
- GraphRAG 本地向量库默认位于 `backend/runtime_logs/rag/qdrant/`。
- Neo4j 是知识图谱、GraphRAG 图增强与 A3 学习包生成的强依赖；运行时不会提供隐式 localhost/password 默认连接，未显式配置、连接失败、服务未启动、GraphRAG 向量集合缺失、图查询未返回结构化 Neo4j 证据或 LangChain Agent 工具只拿到空证据时相关接口直接返回错误，课程删除也会在外部图谱资产清理失败时中止，禁止使用事务库数据、纯语义检索、纯向量结果、课程资料模板、课程元数据或通用 LLM 回答伪装图查询结果。Text2Cypher 在 LLM 不可用时只允许生成受控 Cypher，并且仍必须执行 Neo4j 图查询，不属于业务回退。
- 学生端课程知识图谱结构会按课程维度缓存 10 分钟；缓存命中时仍会先校验 Neo4j 当前可用，Neo4j 故障直接报错，不把缓存作为图谱降级结果。
- KT 当前只保留 `MEFKT`，默认 `single` 模式；`fusion / ensemble` 响应结构保留用于后续扩展。
- 训练器新增显式启用的 MEFKT v4 实验架构：题目条件化读取、双时间尺度遗忘、有界 IRT 区分度与无碰撞外部 skill。默认训练仍为 v3，未替换生产预测器，也未取得 v4 真实长训胜出结论；详见 [模型架构](MEFKT_MODEL_ARCHITECTURE.md) 和 [训练说明](../backend/scripts/MEFKT_TRAINING.md)。
- A3 Agent 已提供学生端画像对话、资源生成、学习包、质量报告、证据跳转、路径绑定、反馈和效果摘要闭环；学生端专题页面为 `/student/agent-learning`，学习包生成优先走 `ws/ai/task/` 实时任务通道，Neo4j 强依赖错误会直接暴露，只有 WebSocket 传输失败才切换 `/api/student/ai/tasks` HTTP 持久化任务入口；页面重新进入课程时会恢复最近一次学习包任务结果或失败状态。
- 学生端 AI 画像、路径、反馈、聊天、学习包、WebSocket `done` 和持久化任务结果会附带 `ai_meta` 透明化元信息，前端通过 `AIMetaBadge` 展示模板兜底、RAG 未命中、KT 统计估计、HTTP 保底等允许降级的输出；Neo4j 强依赖失败仍直接返回错误，不进入降级标识。
- 学生端初始测评已具备本地草稿恢复、离开确认、提交前未答题检查和报告页薄弱点跳学习路径动作。
- 学生端在线作业已具备本机 + 服务端草稿双保险、倒计时自动交卷、待查题标记、提交前未答清单和按状态分组的作业列表。
- 学生端学习画像会展示依据计数和生成时间，反馈报告页具备只保留正式提交的历史列表、建议跳转与打印留档样式。
- 教师端知识图谱管理已具备表格 / 图谱双视图、关系环路校验、删除影响确认，以及 JSON / CSV / Excel 导入预览后确认入库流程。
- 教师端题库管理已接入服务端分页筛选、题型化编辑器、教师/学生共用题目渲染组件、题干全文 hover 预览、题目质量统计，以及 JSON / CSV / Excel 批量导入预览后确认入库流程；逐行错误会阻断确认，未匹配知识点作为非阻塞预警报告。
- 教师端资源管理已具备多文件上传队列、单文件进度和失败重试，资源列表会展示逐资源 GraphRAG 索引状态。
- 教师端作业管理已具备四步组卷向导、创建后发布、提交数与时间状态展示、人工批改工作台和成绩分析面板；人工批改会回写单题分、评语、提交总分和通过状态。
- 教师端班级详情已具备学生画像横向视图，可按多课程班级的课程上下文查看学生风险、掌握均值、薄弱项、正确率和最近活跃，并可前端导出 CSV；教师学生画像详情复用学生端画像展示组件。
- 管理端控制台已接入系统健康卡组，展示 PostgreSQL、Neo4j、RAG、KT 与 LLM 状态；Neo4j 未配置或不可用时显示 error，并标明图谱能力已阻断。
- 管理端用户与激活码治理已支持批量启停用户、一次性临时密码重置、角色变更确认、激活码生成结果复制 / 导出，以及激活码使用人回链。
- 管理端系统日志页已支持状态级别着色、模块 / 操作 / 用户 / 时间范围组合筛选、行详情抽屉、错误上下文复制和默认关闭的 30 秒自动刷新。
- 教师端可通过 `/api/teacher/courses/{course_id}/rag-status` 查看课程 GraphRAG 索引状态，并通过 `/api/teacher/courses/{course_id}/rag-rebuild` 触发后台重建；学生端可通过 `/api/student/ai/tasks` 创建后台 AI 长任务或查询任务结果，`AI_TASK_EXECUTION_MODE=background` 时 HTTP 创建正常返回 202；管理端 `/api/admin/system/health` 会聚合数据库、Neo4j、RAG、KT 和 LLM 配置健康状态。

## 常用命令

### 后端依赖同步

```bash
cd backend
uv sync
```

### 后端健康检查

```bash
cd backend
uv run python manage.py check
uv run python manage.py makemigrations --check --dry-run
uv run python tools.py db-check
uv run python tools.py django-check
```

### GraphRAG / KT / 回归

```bash
cd backend
uv run python tools.py build-rag-index
uv run python tools.py mefkt-status
uv run python tools.py api-regression --all --json
uv run python scripts/profile_p7_4_queries.py
```

### API 契约校验和打包

```bash
npx @redocly/cli lint adaptiveedu@v1
npx @redocly/cli bundle adaptiveedu@v1
```

### 前端验证

```bash
cd frontend
npm run lint
npm run test
npm run typecheck
npm run build
```

### 测试数据与浏览器巡检

```bash
cd backend
uv run python tools.py create-test-data
uv run python tools.py bootstrap-course-assets --course-name "大数据技术与应用"
uv run python tools.py preset-student1-demo-snapshot
uv run python tools.py browser-audit --scenario audit --frontend-url http://127.0.0.1:3000 --api-base-url http://127.0.0.1:8000
uv run python tools.py browser-audit --scenario audit --theme dark --viewport mobile --frontend-url http://127.0.0.1:3000 --api-base-url http://127.0.0.1:8000
```

## 维护原则

1. 只引用当前仓库中真实存在的文件。
2. 只写当前代码已实现的能力，不用文档承诺未接线功能。
3. 接口变化时优先更新 `docs/openapi/` 下的模块化源文件，再用 Redocly CLI 校验并打包 `docs/api.yaml`，最后同步使用说明和 `docs/CHANGELOG.md`。
4. A3 赛题相关功能、接口、演示流程或合规边界变化时，同步 `docs/a3/` 专题文档。
5. 路径、命令、环境变量变更时同步根 `README.md`、`docs/README.md`、`docs/使用说明.md`、`backend/.env.example` 与相关说明。
6. 缓存、依赖目录、测试输出、代理状态和私有配置只进入 `.gitignore`，不进入版本库。
