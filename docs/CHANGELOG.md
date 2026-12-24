# Changelog

## 2026-09-08

### KT / Training — 显式启用的 MEFKT v4 实验架构

- 新增题目条件化 skill 读取/薄弱点表示、长期与短期记忆惰性衰减、低秩能力交互和 0.5–2.0 有界正区分度；BCE 定义不变。
- 外部 skill 直接映射、超容量报错及逐题去重；未知题目的共享 `-1` 不再伪装重复题。
- Full v4 改用逐层输入缓存和有效事件累计位置，统一整窗/逐事件的可见历史；支持中间 padding，候选读取不再重新编码缓存。
- 新增 v4 CLI/消融/容量/seed、checkpoint 配置一致性门禁及训练包依赖；默认仍为 v3，旧 v2/v3 权重可加载。共享候选入口修复空历史 skill 张量 reshape 歧义。
- 验证：17 项 v4 行为测试（含 CPU bfloat16/混合空行）、Full/Lite 默认尺寸各两轮合成数据训练、CPU 2 线程门禁通过。GPU/双卡和真实数据公平对照、课程留出仍待执行；未替换线上模型，未修改 API/数据库/GraphRAG。
- v4 需要重新训练 checkpoint、重新打包代码并更新校验值；生产接入时重建版本隔离的在线状态。原训练产物和 RAG/Neo4j 索引不变。

## 2026-06-30

### Backend / Security — 密码、权限、媒体与后台任务收口

- 统一密码策略入口：注册、用户改密、忘记密码、管理员创建 / 导入 / 重置用户均复用 Django 密码校验器，默认至少 8 位并要求大写字母和数字；管理员自动生成的临时密码也会先通过同一策略。
- 系统性补齐角色权限矩阵：学生端接口显式要求 `IsStudent`，教师端接口显式要求 `IsTeacherOrAdmin`，管理端日志接口要求 `IsAdmin`；课程搜索、认证信息和 KT 模型信息等共享入口保留登录态校验。
- 课程资源文件改为受保护下载接口 `/api/resources/{resource_id}/download`，返回前会按管理员、教师课程管理权或学生选课关系二次授权；生产默认不直接公开 `MEDIA_ROOT`。
- 学生端 AI 长任务创建后默认进入后台线程队列，HTTP 正常返回 202，WebSocket 通过任务分组接收后续 progress/result/done/error；测试环境和显式 `AI_TASK_EXECUTION_MODE=inline` 仍保留同步执行能力。
- 缓存后端显式配置为 `filebased` 默认值，补充 `locmem` / `redis` 配置入口，避免继续隐式依赖每进程内存缓存。
- 运行态 drf-spectacular schema 不再参与 Django deploy check；接口契约继续以 `docs/openapi/` 源文件和 Redocly 校验 / 打包为准。

## 2026-06-18

### Repo Hygiene — 任务补交与无回退收口

- 补交学生测评防丢失页面、学生基础页、教师课程工作台拆分和主题 token 测试相关改动，并把对应 commit 回填到 `AGENT_TODO.md`。
- 学生测评页统一接入答题卡、提交确认、草稿恢复和报告模型归一化测试；学生设置页抽出 `useSettingsView`，班级、资源和设置页完成原生 Naive UI 收口。
- 教师端补齐课程工作台上下文 composable 与课程详情子组件拆分，删除题库旧 JS 残留，并把教师页可见英文 eyebrow 收敛为中文。
- 后端种子课程同步不再吞掉 Neo4j 不可用或同步失败：`seed_database_from_testdata` 导入课程后会直接失败，避免在样例库中制造“事务库课程已建但图谱未同步”的伪可用状态。

### Frontend / Review — P4 学生端复核

- P4 学生端复核补查 AI 助手、知识图谱、学习路径、任务学习、考试、画像与反馈报告的测试和静态口径；`npm run test -- student`、`npm run lint`、`npm run build` 通过，构建仍保留既有 `naive-ui` / `echarts` 大 chunk 警告。
- 修复 AI 助手 GraphRAG HTTP 成功结果缺少 `mode` 时被前端误标为 `llm_fallback` 的问题；现在缺省为 `graph_rag`，并会透传后端 `ai_meta`，避免把图谱增强成功回答展示成通用模型降级。
- 增加 `neo4j_graphrag_tools` 模式中文标签和单测，确认该模式不会被识别为降级回答。

### Docs / Review — P8 性能阶段复核

- P8 阶段 review 复核了分包、ECharts 按需注册、D3 清除、路由 chunk 预热和文档状态；当前源码与锁文件无 D3 直接依赖，业务图表只保留 ECharts 路径。
- 修正根 README 与 A3 开源合规说明中的 D3 依赖残留口径，避免文档继续把已删除的 D3 描述为当前前端依赖。
- 复核结论：P8 仍未达到首屏关键路径 JS gzip -25% 目标，主要瓶颈是 `naive-ui` 大 chunk；真实浏览器 CPU 4x Dashboard 可交互计时和千点图谱 FPS 仍需后续实机验收补测。

### Frontend / Performance — P8-4 感知性能与缓存

- 新增路由 chunk 空闲预热工具，学生、教师、管理员 Dashboard 首次加载成功后会在 idle 时机预热同角色高频页面 chunk，避免用户进入核心二级页时再完整等待动态 import。
- 预热逻辑按角色分组只执行一次，当前首页 chunk 加载失败时不会触发兄弟 chunk 预热，也不会吞掉路由加载错误；新增单测覆盖成功预热与失败不预热。
- A3 部署验收手册补充前端构建产物缓存建议：`/assets/` hash 文件可长期强缓存，`index.html` / `404.html` / `_redirects` 保持短缓存或不缓存。
- 图片审计确认当前业务课程封面仍是固定高度 CSS 背景，壳层 Logo 为本地 SVG 固定尺寸，本轮没有需要改为 `loading="lazy"` 的远程业务图片；后续引入真实课程封面或资源缩略图时需同步宽高占位。
- `npm run test -- prefetch`、`npm run typecheck`、`npm run build` 通过；真实登录态 CPU 4x 节流交互计时未在本轮执行，剩余大 chunk 警告仍集中在 `naive-ui`。

### Backend / AI — LangChain Agent GraphRAG 无回退补强

- LangChain Agent 的 `lookup_course_context` / `query_course_graphrag` 图谱工具不再吞掉 GraphRAG 异常或返回空载荷；图查询失败、载荷异常、空证据都会转为 `Neo4jUnavailableError`。
- `LangChainAgentService.invoke_json` 会识别直接或包装在异常链中的 Neo4j 强依赖错误，并向上抛出，避免外层返回 fallback JSON 伪装为 Agent 已完成回答。
- 新增 LLM 定向回归测试覆盖工具异常、包装异常、runtime 异常和空证据四类路径；`manage.py check` 与 `makemigrations --check --dry-run` 通过。

### Frontend / Performance — P8-3 D3 处置与图谱渲染复核

- 前端 `package.json` / `package-lock.json` 移除 `d3` 直接依赖，`npm ls d3 --depth=4` 为空树；源码搜索未发现 `from 'd3'`、`import * as d3`、`d3.` 或 `useKnowledgeGraphD3` 引用。
- 删除旧的 `components/knowledge/useKnowledgeGraphD3.js`，知识图谱仅保留 ECharts 单实现；大图仍走 `circular` 布局、关闭力导动画并启用 `progressive` 渲染。
- 同步提交前端质量脚本与 Vite 测试 / visualizer 配置元数据，使已提交的 ESLint / Vitest / 构建分析配置在干净检出下可运行。
- `npm run lint`、`npm run test`、`npm run typecheck`、`npm run build` 通过；构建产物中无 `d3` chunk，剩余大 chunk 警告仍集中在 `naive-ui`。

### Frontend / Performance — P8-2 ECharts 按需注册

- `useEChart` 切到 `echarts/core`，显式注册 `BarChart`、`GraphChart`、`RadarChart`、`Grid/Legend/Radar/Title/Tooltip/Transform` 组件、`LabelLayout`、`UniversalTransition` 和 `CanvasRenderer`，避免业务图表继续从包根入口拉入全量 ECharts。
- ECharts 主题注册和图表事件 / option 类型导入全部改走 `echarts/core`，源码搜索已清零 `from 'echarts'` 与 `import * as echarts`。
- ESLint 增加 `no-restricted-imports` 约束，后续禁止从 `echarts` 包根入口或 `echarts/dist/*` 直接导入。
- `npm run lint`、`npm run test`、`npm run typecheck`、`npm run build` 通过；ECharts chunk 从 P8-1 的 1111.41 kB / gzip 364.52 kB 降到 599.62 kB / gzip 200.26 kB，剩余大 chunk 警告主要集中在 `naive-ui`。

### Frontend / Performance — P8-1 Vite 分包与依赖审计

- `vite.config.ts` 的 `manualChunks` 补齐 `vendor` 兜底，除 `vue-core`、`naive-ui`、`echarts` 外的第三方依赖会进入稳定 vendor chunk，避免继续散落进业务 chunk。
- 依赖审计确认前端直接依赖中已无 `d3`；`lodash` / `lodash-es` 由 `naive-ui` 引入，当前 `overrides` 仍有明确来源；`marked`、`axios`、`echarts`、`naive-ui` 保持根直接依赖。
- `npm run build` 通过；本轮新增 `vendor` 77.05 kB / gzip 26.27 kB，`user` chunk 降到 32.34 kB / gzip 10.56 kB，`echarts` 与 `naive-ui` 大 chunk 警告仍保留给 P8-2/P8-3 继续压缩。

### Backend / Docs — Neo4j 显式配置强依赖

- Neo4j settings 装载不再提供隐式 localhost/password 默认连接；未在 `backend/.env` 显式配置三项连接参数时会被判定为未配置，并通过现有 `NEO4J_UNAVAILABLE` 契约直接报错。
- 补充 Neo4j 配置契约回归测试，锁定“未配置、部分配置均不可用；三项齐全才视为已配置”的行为。
- README、docs README、使用说明、`.env.example`、全栈优化方案和 AGENT_TODO 同步强调：Neo4j 未配置、连接失败或服务未启动时不得使用缓存、事务库、纯向量、纯语义或通用 LLM 作为回退。

### Backend / Docs — P7-4 图谱结构缓存与查询审计基线

- 新增 `backend/scripts/profile_p7_4_queries.py`，用 DRF `APIClient` 与 `CaptureQueriesContext` 统计图谱结构、学生画像、学习路径详情、教师班级学生画像、课程资源列表和 KT batch 的 SQL 查询数与耗时；脚本只读取现有数据，不执行破坏性初始化。
- 学生端课程知识图谱结构按课程维度写入 Django cache，TTL 为 10 分钟；缓存只保存 Neo4j 返回的节点与边，当前学生掌握度仍按请求实时叠加。
- 缓存命中时会先执行 Neo4j 轻量连通性校验；Neo4j 未配置、连接失败或服务不可用时仍直接返回 `NEO4J_UNAVAILABLE`，不会把缓存当作降级图谱结果。
- 教师端知识点、关系、整图保存、导入确认和发布成功后会显式失效课程图谱结构缓存；新增回归测试覆盖二次读取缓存命中、缓存命中时 Neo4j 故障直报，以及关系写后缓存失效调用。
- KT batch 预测单次请求限制为 200 个用户，同一 user/course/input 结果短缓存 5 分钟；学生提交知识测评、初始评测、作业或节点小测后会清理对应 user/course 缓存，避免教师侧批量画像继续读旧掌握度。
- 查询审计脚本新增 `--repeat`，可在同一进程内复测短缓存命中；当前复测确认图谱结构第二轮命中缓存后约 20ms，KT batch 第二轮只剩操作日志 SQL，教师班级学生画像列表保持固定批量查询。
- Review 修复 KT cache key 未区分 `knowledge_points=[]` 与未传 `knowledge_points` 的误命中风险，避免空历史批量预测把“空目标列表”和“默认加载课程知识点”两种语义串用。
- P7-4 profiling 基线与缓存命中轮数据已回填到 `全栈优化方案.md` 16.4 节，后续性能回归继续沿用同一审计口径。

## 2026-06-17

### Backend / Docs — Neo4j 无回退审计补强

- 课程级 GraphRAG 问答 helper 去掉 `llm_fallback` 命名残留，统一表达为“必须具备图谱证据”，避免后续维护者误把无证据图增强请求接回通用 LLM。
- GraphRAG runtime 增加 Neo4j 不可用时的直接失败回归测试，确认不会继续检查本地 Qdrant 集合或走纯向量结果伪装图增强检索。
- 文档补充说明：Text2Cypher 在 LLM 不可用时只允许生成受控 Cypher，并且仍必须执行 Neo4j 图查询；Neo4j 未配置、连接失败或启动失败时所有图谱能力直接报错。

### Backend / AI — P7-3 降级透明化后端契约

- 新增统一 `ai_meta` 元字段，包含 `degraded`、`degrade_reason`、`source_count`、`generated_at` 和 `label`，用于标识模板兜底、LLM 调用失败、GraphRAG/RAG 未命中和后续 KT 统计估计等允许降级的 AI 输出。
- 学生端 AI 聊天、GraphRAG 问答、路径规划、知识点介绍、画像/反馈/学习建议、A3 学习包和 `/api/student/ai/tasks` 持久化任务结果会保留或补齐 `ai_meta`，页面恢复任务时也能读取同一份元信息。
- OpenAPI 新增 `AIMeta` schema，并在 `AIResult`、`AITask.result` 和 AI 路径说明中记录该契约；Neo4j 强依赖失败仍直接返回错误，不写成可降级输出。

### Frontend / AI — P7-3 降级透明化展示

- 新增 `AIMetaBadge` 和前端 `aiMetaModels`，统一展示模板兜底、课程证据不足、KT 统计估计和 HTTP 保底等允许降级状态。
- A3 学习包质量区会展示 `ai_meta` 标签；学生 AI WebSocket `done` 事件现在也会携带同一元信息。
- `useAIStreamTask` 在 WebSocket 传输失败转 HTTP 任务链路时会标识 `http_fallback`，但 `NEO4J_UNAVAILABLE` 仍作为业务错误直显并跳过 HTTP fallback；AI 助手消息和任务学习抽屉展示位随学生端大文件拆分后续小块接入。

### Full Stack / AI — P7-2 AI 任务持久化与可恢复

- 新增 `AITask` 持久化模型，记录学生端 AI 长任务的任务类型、状态、通道、参数、进度事件、结果、错误码和开始/结束时间。
- `ws/ai/task/` 现在会在 `start/stage/progress/result/done/error` 事件中携带 `task_id`，成功、校验失败、Neo4j 强依赖失败和未知异常都会写入任务记录。
- 新增 `GET /api/student/ai/tasks`、`GET /api/student/ai/tasks/{task_id}` 与 `POST /api/student/ai/tasks`；POST 作为 WebSocket 传输失败的 HTTP 持久化执行入口，仍然遵守 `NEO4J_UNAVAILABLE` 直接报错、不触发旧 HTTP 回退的契约。
- 前端 `useAIStreamTask` 会保存当前 `task_id`；A3 个性化智能体页进入课程时会恢复最近一次学习包任务，已完成任务回填结果，失败或仍运行中的任务显示恢复提示。

### Full Stack / AI — P7-1 统一 AI 任务 WebSocket 通道

- 新增 `ws/ai/task/` 学生端 AI 长任务通道，支持 `learning_package`、`path_planning`、`profile_analysis`、`feedback_report` 四类任务，并统一推送 `ready/start/stage/progress/result/done/error` 事件。
- 前端新增 `useAIStreamTask`，封装 WS 优先、HTTP 传输失败保底、超时、取消和结构化业务错误处理；`NEO4J_UNAVAILABLE` 等服务端业务错误不会触发 HTTP fallback。
- A3 个性化智能体学习包生成已接入实时任务通道；执行前只发送 `queued` 阶段，真实业务进度通过后续 `progress`/`done.progress_events` 呈现，避免预报未执行阶段；WebSocket 不可用时才显示 HTTP 保底模式。
- 路径规划 helper 现在会让 `Neo4jUnavailableError` 直接穿透为 503，避免把 Neo4j 未配置或不可用模糊成普通路径规划失败。
- A3 学习包生成现在也纳入 Neo4j 强依赖：Neo4j 未配置或不可用时，WS/HTTP 均返回 `NEO4J_UNAVAILABLE`，不会退化为 PostgreSQL 课程资料或模板化资源包；WS 错误事件不再向前端暴露内部异常详情。

### Frontend / Admin — P6-4 控制台健康面板

- 管理端控制台接入 `GET /api/admin/system/health`，新增 PostgreSQL、Neo4j、RAG 索引、KT 模型和 LLM 配置健康卡组，并保留手动刷新入口。
- Neo4j 卡片遵守强依赖口径：未配置、连接失败或不可用时展示 `error`，并明确知识图谱与 GraphRAG 图增强能力已阻断，不提供事务库替代图查询提示。
- RAG 卡片只展示后端真实返回的课程总数、已索引、过期、缺失、失败和构建中计数；无数据时不显示假数字。
- 新增控制台健康模型单测，覆盖 Neo4j error 展示、RAG 计数字段和概览统计归一化。

### Frontend / Admin — P6-3 系统日志可观测性

- 系统日志页补齐状态级别着色，按 `INFO / WARNING / ERROR` 展示成功、异常响应和失败日志，失败行增加浅色提示并可一键复制错误上下文。
- 筛选栏扩展为日志状态、模块、操作类型、用户 ID、关键词和时间范围组合筛选；时间范围支持全部、今天、近 7 天和自定义日期，并复用后端 `module/action_type/user_id/level/keyword/start_date/end_date` 查询参数。
- 行点击打开日志详情抽屉，展示用户、模块、操作、请求路径、响应码、IP、User-Agent、错误信息和格式化请求上下文 JSON。
- 新增 30 秒自动刷新开关，默认关闭；刷新时保留当前表格和分页状态，避免列表滚动与列宽抖动。
- 后端日志列表补齐 `action` 旧查询参数到 `action_type` 的兼容，新增前端视图模型单测和后端日志筛选回归测试。

### Full Stack / Admin — P6-2 用户与激活码治理操作流

- 用户管理新增真实批量启用 / 停用接口与前端批量操作，后端会自动排除当前管理员账号，避免批量停用自己。
- 管理员重置用户密码时若不填写新密码，后端会生成一次性临时密码并只在本次响应中返回；前端弹窗提醒“仅展示一次”并支持复制。
- 编辑用户角色前增加二次确认，提示角色变更会影响下次登录后的路由和权限入口；用户新增、编辑、启停、删除、批量启停、重置密码的成功反馈均明确提示系统将记录审计日志。
- 激活码管理补齐按状态筛选、使用人回链、生成结果弹窗、复制全部和本次生成 CSV 导出；生成数量与后端上限统一为 1 到 50 个。
- 管理员用户与激活码治理操作补充 OpenAPI、使用说明和前端 / 后端回归测试，系统日志描述会把单条启停、批量启停、批量删除和重置密码归入用户治理语义。

### Frontend / Admin — P6-1 列表页范式统一

- 管理端用户、课程、班级、激活码和系统日志五个列表页统一接入 `useServerTable`、`ToolbarRow` 与批量选择栏，筛选变更会清空选择并回到第一页。
- 用户与激活码页接入后端批量删除和按当前筛选导出；课程和班级因暂无服务端批量/导出接口，仅提供当前页所选 CSV 导出；日志页仅保留选择计数和按当前筛选导出，避免伪造批量操作。
- 行操作收敛为主操作直显、次操作进入 dropdown；列表列宽、横向滚动和长文本省略按管理端密集表格范式统一。
- 当前管理端列表接口未暴露统一服务端排序参数，前端不展示排序 UI，避免把客户端临时排序伪装成服务端真实行为。
- review 后补齐当前管理员字符串 ID 批量自删保护、日志导出 `level` 筛选复用、日志导出 OpenAPI 参数、用户/激活码/日志导出的 CSV 公式注入防护、翻页或切换 pageSize 时清空跨页选中态，以及用户管理页首屏加载回归测试；日志页移除无真实批量动作的选择栏。

## 2026-06-16

### Full Stack / Teacher — P5-7 班级与学生画像横向视图

- 教师端班级详情的学生列表升级为画像横向视图，支持按多课程班级的 `course_id` 切换上下文，展示平均掌握度、班级均值、薄弱项数量、答题正确率、最近活跃和风险标记，并可按关键列排序。
- 班级学生画像摘要接口补齐课程选项、班级均值、周活跃数、学生风险原因和最近活跃时间；最近活跃聚合答题历史、掌握度更新时间、正式作业提交和学习路径节点进度。
- 新增前端 CSV 导出当前班级/课程学生画像概览，包含掌握度、风险等级和风险原因，便于教师线下跟进。
- 教师端学生画像详情复用学生端画像归一化模型与 `components/profile` 共用能力雷达、掌握度卡片，同时保留教师视角的答题统计、画像刷新和历史记录。
- 同步 OpenAPI、使用说明和文档总览，补充班级画像横向视图与导出行为说明。

### Backend / Docs — P7-6 Neo4j 强依赖与无图谱回退

- Neo4j 未配置、连接失败、服务未启动或图查询失败时，学生端/教师端知识图谱与 GraphRAG 图增强接口统一返回 `NEO4J_UNAVAILABLE` 错误，禁止使用事务库知识点/关系表伪装图查询结果。
- GraphRAG 图增强 runtime 现在把 Qdrant 向量集合缺失、Neo4j GraphRAG 投影不可用、ToolsRetriever 未返回 Text2Cypher 图证据都视为强依赖失败；`graph-rag/ask`、课程上下文 AI chat 与学生 AI WebSocket 不再退化为纯语义检索、纯向量结果或通用 LLM 回答。
- 教师端知识点、关系、整图保存、导入、发布、题库、资源变更、课程创建导入归档和课程删除会在事务边界内校验或清理 Neo4j / GraphRAG 外部资产；Neo4j 不可用、GraphRAG 刷新失败、同步失败或删除清理失败时整体失败并回滚 PostgreSQL。普通写链路已发生的外部图谱副作用会在失败响应前按当前数据库真相补偿重同步 Neo4j，并清理课程 GraphRAG 外部物化产物；课程删除链路若部分外部清理已执行后失败，会保留事务库课程，需重试删除或重建课程 GraphRAG 产物恢复一致性。
- 学生 AI WebSocket 图谱问答的强依赖失败事件补齐 `code` / `error_code` / `error.type`，前端流式状态机保留结构化错误并跳过 HTTP 通用回答 fallback。
- 管理端系统健康接口中 Neo4j 未配置或不可用统一标记为 `error`；同步 `.env.example`、OpenAPI、使用说明、README 和 A3 文档中的强依赖口径。
- 课程知识库导入后的 Neo4j 同步不再吞错；Neo4j 不可用会直接中止导入链路并暴露失败。

### Full Stack / Teacher — P5-6 作业管理与成绩分析

- 教师端作业管理页改为“作业列表 / 批改工作台 / 成绩分析”三页签；创建作业改为基本信息、选题、设置、发布四步向导，并支持按题型与关键词筛选后随机抽题。
- 作业列表补齐未开始、进行中、已截止等状态徽标，展示开始时间、截止时间和提交数；创建后可选择班级并立即发布，发布参数会同步开放时间与截止时间。
- 新增批改工作台：教师可按学生与题目逐项查看作答、参考答案、自动得分、人工分和评语；保存人工分后会重算提交总分与通过状态，并保留当前批改位置。
- 新增成绩分析面板：展示提交数、均分、通过率、最高/最低分、分数分布、逐题正确率和低分学生列表，低分学生可直达教师端学生画像。
- 后端新增 `POST /api/teacher/exams/{exam_id}/students/{student_id}/grade` 人工批改单题接口，并让成绩列表、学生详情和题目分析优先使用人工分；同步 OpenAPI、文档和考试模块回归测试。

### Full Stack / Teacher — P5-5 资源管理与 RAG 索引透明化

- 教师端资源管理页新增课程级 GraphRAG 索引状态栏，展示课程索引状态、资源覆盖数、索引文档数和最近索引时间，并支持手动触发课程索引后台重建。
- 资源列表新增逐资源 RAG 状态徽标，按后端状态展示已索引、索引中、待刷新、未索引和索引失败，并在 hover 中展示资源级原因或处理说明。
- 批量导入入口收敛为真实可用的多文件上传队列：每个文件独立显示进度、绑定知识点、失败原因和单文件重试，上传成功后刷新资源列表与 RAG 状态。
- 后端资源列表、创建、上传、详情、更新、删除和知识点绑定接口补齐课程管理权限校验；`/api/teacher/resources/upload` 上传后也会触发课程 RAG 索引刷新。
- 新增资源管理模型单测与资源接口越权回归测试，并同步 OpenAPI 和使用说明。

### Backend / Docs — P7-5 RAG 索引状态与系统健康接口

- 新增教师端课程 RAG 状态接口，按课程返回 `indexed / building / stale / absent / failed` 状态、索引时间、文档数、资源覆盖数、资源级索引状态和 GraphRAG 产物摘要。
- 新增教师端课程 RAG 后台重建接口，复用现有 `refresh_rag_corpus` 构建链路，并通过进程内 building 状态防止同一课程重复触发重建。
- 新增管理端系统健康接口，聚合 PostgreSQL 迁移状态、Neo4j 配置可用性、RAG 课程索引概览、MEFKT 模型状态和 LLM Key 配置状态；Neo4j 未配置或不可用时显示 `error`。
- 补充 RAG 状态、重建防重、课程权限和管理端健康接口回归测试，并同步 OpenAPI、使用说明和文档总览。

### Full Stack / Teacher — P5-4 题库管理增强

- 教师端题库列表接入 `useServerTable` 服务端分页，支持题型、难度、知识点和关键词组合筛选；题干列保留截断展示并通过 hover 查看全文。
- 新增 `components/question/QuestionRenderer.vue`，教师编辑预览和学生考试作答页共用同一题目渲染组件，单选、多选、判断、填空、简答和编程题渲染口径保持一致。
- 题目编辑器改为按题型切换答案控件，知识点绑定改为树选择器，并在保存前校验选择题选项和正确答案。
- 题库批量导入改为“模板下载 -> 上传 -> 服务端校验报告 -> 确认入库”，支持 JSON / CSV / Excel，预览返回可导入数、重复题干数、逐行错误和非阻塞预警；确认入库时重复题干自动跳过，未匹配知识点会进入结果报告。
- 后端题库列表新增 `content_full/exam_count/attempt_count/correct_count/accuracy_rate`，教师端可看到被组卷次数和学生正确率；题目列表、详情、导出、创建、更新、删除、批量删除、关联知识点和导入均补齐课程管理权限校验。
- 新增后端题库导入预览 / 确认 / 权限 / 质量统计回归测试，并补充多选答案回填前端模型单测和 OpenAPI / 使用说明。

### Full Stack / Teacher — P5-3 知识图谱管理增强

- 教师端知识图谱管理页改为表格 / 图谱双视图：表格支持搜索、章节筛选、分页、批量选择和真实删除影响确认；图谱层保持只读，点击节点进入右侧知识点编辑抽屉，关系维护统一走表单。
- 关系编辑支持先修、包含和相关三类关系；前端先做自引用与先修环路预检，后端关系接口同步增加关系类型白名单、同边类型更新和先修环路阻断。
- 批量导入改为“上传预览 -> 校验报告 -> 确认入库”，支持 JSON / CSV / Excel，预览会返回重复知识点、逐行错误和关系统计，存在校验错误时后端拒绝确认写库。
- Review 后补齐导入关系字段归一化，模板的 `from_point_name/to_point_name` 与导出 JSON 的 `from_point_id/to_point_id` 都可回灌；整图保存复用关系类型和先修环校验，失败时不会先删除旧关系。
- 关系编辑新增后端 `PUT /api/teacher/knowledge-relations/{relation_id}` 原子更新端点和类型，删除关系与知识点详情/删除补充课程管理权校验，避免跨课程误删或越权读取删除影响。
- 新增教师端知识图谱模型与状态机单测，并补充后端导入预览、确认入库、导入错误阻断、关系环路和关系类型更新回归。

## 2026-06-15

### Frontend / Teacher — P5-1 教学中心与 P5-2 课程工作区统一

- 教师端教学中心改为课程概览 + 待办 + 风险学生 + 最近班级的工作台结构，复用 `useTeacherCourseContext` 收敛课程统计、待办、风险学生和四区入口。
- 新增 `CourseWorkspaceTabs` 与 `teacherCourseWorkspaceModels.ts`，课程概览、题库、资源、知识图谱和作业页面共享同一组工作区 tabs 和路由路径模型，课程上下文在四区间不再断裂。
- 教学中心和课程概览页统一补齐可下钻入口，风险学生卡片可直接进入画像，课程卡片和工作区动作保持一致。
- 新增教师端课程上下文单测与工作区模型单测；已通过 `npm run typecheck`、`npm run test`（38 个 spec / 113 个测试）和 `npm run build`。仍保留既有 `echarts` / `naive-ui` 大 chunk 警告，后续交给 P8 收口。

## 2026-06-14

### Full Stack / Student — P4-10 学习画像与反馈报告页

- 学生画像接口新增 `evidence_meta`，前端会在画像总结和 AI 建议旁标注“基于 N 条学习记录 / M 个测评维度”与最近生成时间；提交画像刷新后可继续浏览，完成或失败会给出全局提示，持久化异步任务留待 P7-2 收口。
- `/student/profile` 补齐薄弱知识点行动列表，薄弱项可直接定位知识图谱，或带 `focus_point_id/source=profile` 进入学习路径继续学习。
- 新增 `GET /api/student/feedback` 反馈报告历史列表，仅返回正式提交产生的报告摘要，避免草稿报告污染历史；`/student/feedback/:reportId` 增加历史侧栏并高亮当前报告。
- 反馈报告正文改为综合分析、薄弱知识点、改进建议、下一步任务、掌握度变化和答题详情的结构化渲染；AI 文本走统一 Markdown 安全出口，建议动作只做真实可用的知识图谱定位或学习路径跳转。
- 反馈报告页补齐打印样式，打印时隐藏导航、历史侧栏和操作按钮，保留成绩、AI 分析、掌握度变化与答题详情用于留档。

### Full Stack / Student — P4-9 在线作业与考试防丢失

- 学生作业草稿补齐服务端快照：`GET/POST /api/student/exams/{exam_id}/draft` 返回 `submitted/has_draft/answers/answer_count/saved_at`，保存草稿会拒绝已提交作业并只统计非空答案。
- 最终交卷允许空答案 payload，倒计时到时可自动提交空卷；从草稿转正式提交时会刷新 `submitted_at` 为真实交卷时间，避免草稿保存时间污染提交时间。
- 学生作业列表返回 `has_draft/draft_answer_count/draft_saved_at`，并按“进行中 / 未开始 / 已截止 / 已完成”分组展示；草稿中的作业按钮显示“继续作业”，已完成作业进入反馈报告。
- 作答页接入本机草稿 + 云端草稿双保险、恢复弹窗、吸顶倒计时、5 分钟提醒、到时自动交卷、答题卡导航、待查标记和提交前未答题清单。
- Review 后将 `ExamSubmission` 草稿/正式交卷状态显式化为 `status/draft_saved_at` 并迁移历史负分草稿；草稿保存与正式提交使用同一行锁，结果页、反馈生成、教师统计、学习活动只认正式提交，晚到草稿不会覆盖已提交成绩。
- 草稿和提交接口复用学生作答门禁：未发布、未开始、已截止或非当前学生班级/课程可见范围的作业不能直接写草稿或提交。
- 浏览器冒烟覆盖真实 `student1` 登录态：桌面与 390px 移动端 `/student/exams` 无横向溢出、草稿 1 题与“继续作业”可见、控制台 warning/error 为 0；`/student/exam/654` 云端草稿恢复弹窗、答题卡已答状态和恢复提示可用。
- 顺手补齐作业页、作答页、课程选择页与壳层菜单的 Naive UI 显式组件导入，删除开发态运行时组件解析 warning。

### Frontend / Student — P4-8 Agent 学习页质量与效果闭环

- `AgentLearningView.vue` 拆为 `agent-learning/` 子组件和 `useAgentLearningView` 状态编排，主文件收敛到 184 行；课程切换时会清空旧课程运行结果和画像追问状态。
- 画像对话显性展示后端 `missing_slots` 与下一轮追问，点击缺失字段可把中文追问填回输入框；资源包生成继续使用 HTTP 同步结果，P7-1 WebSocket 未接入时在运行轨迹区标注为“同步降级模式”。
- 质量报告可视化展示总分、缺失资源类型、warnings/errors、逐资源检查项和防幻觉提示；`agentEvidenceModels.ts` 统一证据来源语义，`EvidenceDrawer` 支持知识点证据跳转知识图谱、课程资源证据跳转资源库，缺 ID 的知识点证据不会展示假跳转。
- 效果摘要新增完成率、平均评分、最近反馈卡片，以及受影响知识点 chips，可跳转 `/student/knowledge-map` 继续定位；反馈提交后刷新 effect-summary。
- 课程资源页会读取证据跳转带来的 `keyword/type/point_id` 查询参数并同步筛选条件，避免只打开资源库而不定位。
- 新增 Agent 学习页模型单测与证据抽屉事件单测；已通过 `npm run typecheck`、`npm run test`（31 个 spec / 98 个测试）、`npm run build` 和本卡定向 lint。全量 `npm run lint` 仍被非本卡旧债阻塞。

### Frontend / Student — P4-6 任务学习页拆分与首屏前置

- `frontend/src/views/student/TaskLearningView.vue` 拆出 `task-learning/TaskLearningIntroCard.vue` 与 `task-learning/TaskLearningStageTestCard.vue`，任务学习页主体改为更清晰的内容区 + 侧栏 + 底部介绍卡结构。
- AI 知识点介绍从首屏顶部挪到内容区之后，首屏先展示资源/目标/进度/作业，介绍卡异步补进，不再抢占首屏主内容。
- `TaskLearningView.css` 新增 `intro-section` 与 `stage-test-anchor` 间距，`npm run typecheck`、`npm run build` 以及 desktop/mobile Playwright 复测通过，`documentElement.scrollWidth` 与视口宽度一致。

### Frontend / Student — P4-7 AI 助手会话持久化与停止生成

- `useAIAssistantSessions` 按用户 + 课程隔离并持久化最近 50 个会话，刷新后会把未完成的流式消息收敛为 `stopped`，历史抽屉可直接切换会话并继续追问。
- `useStudentAIStream` 停止生成会关闭 WebSocket / abort HTTP fallback 并保留已收到内容；WebSocket 中途断开时也会收敛为 `stopped`，不再悬挂“生成中”。
- AI 助手消息来源 chips 仅开放安全链接，只有名称没有 ID 的伪知识点快照不会再落盘或跳转；`/student/ai-assistant` 同步补充使用说明。
- 已通过 `npm run typecheck`、`npm run test` 与 `npm run build`。

### Frontend / Shell — 学习路径页壳层对齐

- `frontend/src/layouts/DefaultLayout.css` 让顶栏和网络提示条复用 `--page-padding` 作为横向边距，并按容器宽度扣减自身宽度，修正学习路径页在大屏下顶栏右侧越界 18px 的视觉溢出。
- 通过 Playwright 复测 `student/learning-path`，`documentElement.scrollWidth` 与 `innerWidth` 保持一致，`npm run build` 通过。

## 2026-06-13

### Full Stack / Student — P4-4 知识图谱深化

- 学生知识图谱收敛为 ECharts 单实现：删除未引用的 D3 composable，并从前端直接依赖中移除 `d3`，后续 P8-3 只需复核 bundle 中无全量 D3。
- 图谱组件补齐搜索联想定位、章节筛选、掌握度区间筛选、缩放 / 适配视图、常显掌握度图例和先修关系箭头；节点 >300 时自动关闭力导动画、切换 circular 布局并启用 progressive 渲染。
- 学生知识点详情抽屉展示我的掌握度、最近练习、相关资源、相关题目数、先修 / 后续知识点，并将 GraphRAG 证据改为“深入解释”显式二段加载。
- 后端知识点详情回归测试覆盖抽屉所需的资源数、题目数、最近练习和资源 URL 字段；前端新增图谱模型单测覆盖掌握度归一化、搜索过滤、邻域保留和大图模式。

### Frontend / Student — P4-3 测评防丢失与报告增强

- 知识测评、能力评测和习惯问卷统一接入 `useAnswerDraft` + `useLeaveConfirm`：草稿 localStorage key 含测评类型、用户、课程和 assessment/survey 维度，答题变化即时保存，重进页面可选择恢复，未提交离开时触发路由与浏览器双确认。
- 三类测评统一新增顶部进度、题目答题卡、已答/未答/标记待查三态、移动端底部抽屉答题卡、左右方向键切题和提交确认弹窗；确认弹窗会列出未答题号并支持跳题检查。
- 能力评测提交补齐 `course_id`，习惯问卷改用 `n-steps` 按 5 题一组展示，减少长问卷压迫感。
- 测评报告页重组为总评卡、知识点掌握雷达、可排序掌握度明细表、薄弱点行动区、AI 建议和答题详情；薄弱点按钮跳转 `/student/learning-path` 并携带 `weak_points`、`course_id` 与 `source=assessment_report`。

### Full Stack / Student — P4-2 课程选择页筛选与切课刷新

- `GET /api/courses` 课程项新增 `term/knowledge_count/resource_count/total_nodes/completed_nodes/progress_rate`，并返回 `current_class_id`；学生切课接口现在会尊重 `class_id`，修复同一课程发布到多个班级时上下文可能选错班的问题。
- 学生课程选择页新增 300ms 搜索防抖、学期筛选、继续上次课程快捷条、卡片统计字段、显式已选状态和键盘可达的课程卡片；选课后优先跳转 `redirect` 查询参数，否则进入 Dashboard。
- `courseStore` 新增 `courseContextKey/courseContextVersion`，Dashboard、学习路径、知识图谱监听课程+班级上下文变化刷新；切课时同时清空测评状态缓存，避免新课程继续读旧测评状态。
- 同步 `docs/openapi/paths/courses_public.yaml` 和 `docs/使用说明.md`，记录课程列表统计字段、课程选择交互和 redirect 行为。

### Full Stack / Student — P4-1 Dashboard 行动导向重构

- 学生 Dashboard 改为一次请求 `GET /api/student/dashboard?course_id=...` 渲染首屏，后端保留旧 `progress/study_time/nodes_preview/recent_mastery/pending_exams` 字段，并新增 `continue_node/todo/weak_points/recent_activity/latest_feedback/agent_run`。
- 后端聚合接口修正学习时长为已完成节点 `estimated_minutes` 求和；待完成作业复用学生端考试可见性规则，不再依赖已失效的 `exam_type="exam"` 过滤。
- 前端 `DashboardView.vue` 拆为 `dashboard/` 子组件，主文件收敛到 140 行；新增继续学习、今日待办、掌握度速览、近 7 天活动、最近反馈、Agent 学习包与快捷入口卡片。
- 新增 `dashboardModels.ts` 统一收敛聚合 payload，首屏卡片均使用 `SectionCard` 的 loading/empty/error 状态，移动端 390px 下保持单列布局。
- 同步 `docs/openapi/paths/learning.yaml` 和 `docs/使用说明.md`，记录 Dashboard 聚合字段与首屏数据来源。

### Frontend / Shell — P3-1 路由反馈

- 路由守卫补齐 TypeScript 签名，并接入全局 loading bar：`beforeEach` 开始、`afterEach` 结束、`onError` 标记失败，登录跳转与权限拦截不再留下悬挂进度条。
- 页面滚动恢复迁移到 Vue Router `scrollBehavior`，浏览器后退优先使用 `savedPosition`，普通跳转回到页面顶部。
- 新增路由守卫单测，覆盖 loading bar start/finish/error 与鉴权重定向关键分支。

### Frontend / Shell — P3-2 响应式壳层

- `DefaultLayout` 切换为 TypeScript，并使用 Naive `n-layout-sider` 管理桌面侧栏宽度折叠；平板断点默认折叠并持久化到 `sidebar_collapsed`，桌面恢复时保持用户选择。
- 新增 `useBreakpoint` composable，封装 767px / 1023px 媒体查询与 resize fallback，供壳层和后续页面复用；新增单测覆盖桌面、平板、移动边界和卸载解绑。
- <768px 时侧栏转为 `n-drawer` 移动抽屉，顶栏按钮打开导航，菜单选择后自动关闭；内容区统一 `max-width: 1440px` 居中并按移动端收紧 `--page-padding`。
- 面包屑改为从 `route.matched` 和 `meta.title` 生成两级结构，新增 `routeTitles.ts` 供守卫 document title 与壳层共享标题解析。

### Frontend / Shell — P3-3 状态化内容卡片

- `SectionCard` 新增 `ready/loading/empty/error` 状态能力，默认提供三行骨架、带下一步动作的空态文案和含重试按钮的错误态；新增单测覆盖 ready、empty action 与 retry 事件。
- `useServerTable` 新增 `error` ref，列表请求失败时清空旧行、归零总数并暴露错误态，同时保持原有 `void refresh()` 调用契约不产生未处理 Promise。
- 学生课程资源页、教师题库页、管理端系统日志页接入状态化 `SectionCard`：筛选栏保留，列表为空时给出可行动文案，接口失败时展示错误态与重试入口。
- 学生资源页补卡片流骨架；教师题库与 admin 日志在无结果时隐藏分页，避免空表格和空分页同时出现。

### Frontend / Auth — P3-4 登录注册体验

- 登录页新增“记住账号”选项，仅保存账号名；登录失败后保留账号、清空密码并聚焦密码框，避免用户重复输入用户名。
- 登录与注册页补齐输入框初始聚焦、回车推进/提交和重复提交保护；注册页改为三步流程（账号信息 → 身份确认 → 确认创建）。
- 教师注册步骤内联说明激活码来源与身份限制；最后一步展示账号、邮箱、身份和脱敏激活码摘要。
- 新增 `authMessages.ts` 将常见登录、注册、激活码、密码校验错误映射为可行动中文文案，并补 3 个单测。
- 登录页和注册页显式导入 Naive Form/Input/Button/Steps/Alert 等组件，修复开发环境下认证页依赖隐式组件解析的警告与不可操作输入框。

### Frontend / Shell — P3-5 全局错误与网络状态

- `feedback.ts` 新增同类型同文案 2 秒去重窗口，并在清理 feedback bridge 时同步清空去重缓存，避免连续接口失败刷屏。
- 新增 `useNetworkStatus` composable，监听浏览器 `online/offline` 状态；默认壳层离线时显示常驻 `n-alert`，恢复后自动隐藏并提示“网络已恢复”。
- 路由 `onError` 识别懒加载 chunk 失效（`Failed to fetch dynamically imported module` / `ChunkLoadError` 等）并弹出“应用已更新”通知，提供一键刷新动作。
- 新增单测覆盖 feedback 去重、网络状态事件解绑和 chunk 失效刷新通知。

### Frontend / A11y & Safety — P3-6 基线收口

- `utils/markdown.ts` 记录 P3-6 `v-html` 白名单；当前 5 个 `v-html` 出口均经 `renderMarkdown` 或 `renderMarkdownInline` 的 allowlist sanitizer。
- 知识测评题干从直接渲染后端标题改为 `renderMarkdownInline`，补齐最后一个未走统一 Markdown sanitizer 的 HTML 出口。
- 全局补 `focus-visible` 焦点环，暗色模式使用更亮品牌色；默认壳层品牌入口、移动抽屉头、课程切换器、用户菜单改为可聚焦 button。
- 主题切换、Agent 资源卡证据/反馈、任务学习抽屉发送按钮等高频图标按钮补 `aria-label` / `title`。
- 全局 `prefers-reduced-motion: reduce` 下收敛页面过渡、悬浮位移与认证页背景动画；主题 token 单测新增暗色次要文本对比度 ≥4.5:1 断言。

### Frontend / Refactor — P2 JS→TS 收尾

- 学生端 JS→TS 迁移落账：`useStudentAIStream` 已完成判别联合 payload、返回值和 options 类型化，并新增状态机单测覆盖 chunk 累积、done 覆盖与 WebSocket 失败 HTTP fallback。
- 教师端剩余 7 个业务 JS 全部迁移为 TS：资源管理、题库管理、知识图谱管理、作业管理的 composable 与模型层均补齐文件头、视图模型类型、上传/表单/分页边界类型和未知 payload 窄化。
- `frontend/src` 下业务 `.js` 文件已清零，ESLint 已移除 P0 过渡期 `src/**/*.js` 宽松 override；题库/作业模型中旧 `danger` 标签语义同步收敛为 Naive 原生 `error`。
- P2-9 任务卡范围已按实际剩余文件修订为 7 个教师端 JS，避免后续执行继续引用过窄清单。
- P2 完成后 review 修复：`utils/markdown.ts` 增加 allowlist HTML sanitizer，AI 助手、任务学习和 Agent 资源卡等 `v-html` Markdown 出口不再保留 `script`、事件属性或 `javascript:` 链接；教师端题库/资源批量导入在提交前补充 `xlsx/xls/csv` 扩展名校验。

### Validation

- 已通过 `npx @redocly/cli lint adaptiveedu@v1` 与 `npx @redocly/cli bundle adaptiveedu@v1`。
- 已通过后端 `uv run python manage.py check`、`uv run python manage.py makemigrations --check --dry-run`、`uv run python tools.py django-check`、`uv run python tools.py db-check`。
- 已通过 `uv run python manage.py test learning.tests.test_dashboard --verbosity 2`。
- 已通过 `uv run python manage.py test exams.tests.test_exams.ExamDraftContractTests --verbosity 2` 与 `uv run python manage.py test exams.tests.test_exams --verbosity 2`。
- 已通过 `uv run python tools.py student-flow-smoke --base-url http://127.0.0.1:8010 --json`；默认 8000 端口在本机返回 `WinError 10013`，验证时使用临时 8010 端口。
- 已通过 `npm run typecheck`。
- 已通过 `npm run lint`。
- 已通过 `npm run test`（33 个 spec / 103 个测试）。
- 已通过 `npm run build`；仍存在既有 `echarts` / `naive-ui` 大 chunk 警告，留给 P8 分包与按需加载处理。
- 已通过 `npx eslint src/views/student/ExamView.vue src/views/student/ExamTakingView.vue src/views/student/useExamTaking.ts src/views/student/examTakingModels.ts src/views/student/exam-taking/ExamTakingHeader.vue src/views/student/exam-taking/ExamQuestionPanel.vue src/views/student/exam-taking/ExamAnswerNavigator.vue src/views/student/CourseSelectView.vue src/layouts/LayoutCourseSwitcher.vue src/layouts/LayoutUserMenu.vue src/layouts/TheSidebar.vue --max-warnings 0`。
- 已通过 P4-9 Browser smoke：真实后端登录 `student1` 后访问 `/student/exams` 与 `/student/exam/654`，桌面 1280px 与移动 390px 均无横向溢出，云端草稿恢复、草稿列表标识、答题卡已答状态可用，新控制台 warning/error 为 0。
- 已通过 P4-1 Playwright smoke：拦截聚合 Dashboard/课程/菜单/用户接口后访问 `/student/dashboard`，390px 下 `scrollWidth=clientWidth=390`，继续学习、待办、薄弱点、近 7 天活动、最近反馈和 Agent 学习包卡片均出现，控制台错误为 0。
- 已通过 P3-2 Playwright smoke：拦截本地 API 后访问 `/student/dashboard`，390px 下 `scrollWidth=clientWidth=390`、移动抽屉可打开、桌面侧栏可恢复且 console error 为 0。
- 已通过 P3-3 Playwright smoke：拦截学生资源接口返回 500 时，`/student/resources` 可展示“资源加载失败”和重试按钮，390px 下无横向溢出；控制台仅记录预期模拟接口错误。
- 已通过 P3-4 Playwright smoke：模拟登录 401 后账号保留、密码清空、人话错误提示出现；模拟教师注册 400 后三步注册页展示激活码失效提示，390px 下无横向溢出。控制台仅记录预期模拟接口错误。
- 已通过 P3-5/P3-6 Playwright smoke：模拟登录态访问 `/student/dashboard`，390px 下 `scrollWidth=clientWidth=390`，移动导航、课程切换、用户菜单均为可聚焦按钮；Playwright `context.setOffline(true)` 后显示“网络已断开”，恢复在线后自动消失，控制台错误为 0。

## 2026-06-12

### Frontend / Tooling — P0 质量工程基线

- 新增 ESLint 9 flat config，接入 `npm run lint` / `npm run lint:fix`，先以错误预防规则覆盖 `src`、巡检脚本和 Vite 配置，模板格式重排与 JS→TS 收紧留给后续批次。
- 新增 Vitest + happy-dom 单测基建，首批覆盖 API 错误规范化、认证 token 存储、课程 store、Markdown 渲染与课程封面工具，共 5 个 spec / 26 个断言。
- 接入 `rollup-plugin-visualizer`，通过 `ANALYZE=1 npm run build` 输出本地 `stats.html`；P0 基线已回填到 `全栈优化方案.md` 16.4。
- 浏览器巡检新增 `--theme light|dark|system` 与 `--viewport desktop|mobile` 参数，截图按主题/视口分目录输出，并将 `console.error` / `pageerror` 计入巡检失败。

### Frontend / Theme — Fluent 2 双主题基座

- `frontend/src/theme/` 新增亮/暗双主题语义 token、Naive UI overrides 生成器和 CSS 变量映射，保留旧 CSS 变量别名以降低页面迁移风险。
- 新增 `useThemeStore`，支持 `light / dark / system`、系统主题监听、localStorage 持久化、`html.dark` 和 Fluent CSS 变量应用。
- `App.vue` 的 `n-config-provider` 已接入 Naive `darkTheme`、动态 overrides 和 `n-global-style`。
- 扩展 Naive UI 组件级 overrides，承接 Card、Button、Table/DataTable、Input/Select、Dropdown/Popover、Dialog/Drawer、Alert/Message 和 Tag 的 Fluent 2 外观；`styles/index.css` 不再用全局 `!important` 覆盖 `.n-*` 组件默认样式，仅保留页面头部等语义类样式。
- 新增认证页三段式主题切换控件与用户菜单外观主题子菜单，并将默认壳层、认证页和玻璃拟态外观收敛到 Fluent 变量，暗色下不再依赖浅色硬编码背景。
- 新增 Fluent ECharts 主题助手与 `useEChart` 生命周期 composable，雷达图和学生画像掌握度柱状图已改为主题联动、ResizeObserver 自适应和主题切换重建。
- 知识图谱 D3 实现改读 CSS 变量，节点、关系线、箭头、图例、画布和详情抽屉可随亮/暗主题切换；未提前执行 P8 的 ECharts/D3 按需加载迁移。
- 全局 `.markdown-body`、AI 消息和任务学习消息补齐标题、链接、行内代码、代码块、引用和表格的亮/暗主题样式，Agent 资源卡、任务学习与 AI 助手的局部硬编码文本/代码块颜色同步收敛。

### Frontend / Refactor — P2 原生 Naive UI 试点

- 新增 `useServerTable` 服务端分页表格状态机，统一 `page/pageSize/itemCount/loading`、筛选重置和 DataTable `pagination` 对象，并新增 3 个单测覆盖分页参数、页大小重置和重叠刷新只采纳最新结果。
- 激活码管理页完成原生 Naive UI 试点：旧 `n-table-column` / `v-loading` / 旧分页事件改为 `n-data-table remote`、render columns、`n-modal preset="card"` 和 `n-form` rules 校验。
- 激活码 API 增补查询、列表项和生成 payload 类型，试点页切换为 `script setup lang="ts"` 后由类型系统覆盖接口映射。
- 404 页面切换为 TypeScript 脚本并改用 Fluent 主题变量，避免浅色硬编码背景和文本色。

### Frontend / Refactor — P2 管理端批次

- 管理端用户、课程、班级、日志、设置与仪表盘页完成原生 Naive UI 迁移，旧 `v-loading`、`n-table-column`、旧分页事件、`type="danger"` 与全局图标兼容导入已在 `views/admin` 清零。
- 用户管理主文件拆出 `views/admin/users/` 下的类型、模型映射、表格列和编辑弹窗，主文件降到 350 行以内；课程、班级和日志列表统一接入 `useServerTable` 远程分页。
- 日志与统计 API 增补 TypeScript 请求/响应类型；日志页改为 `n-data-table remote`、日期/状态/关键字筛选和错误状态标签；仪表盘改用 `n-spin` 与 Fluent 主题变量，移除硬编码渐变和旧图标兼容导入。
- 设置页切换为 `script setup lang="ts"` 与 Naive `v-model:value` 绑定，保留当前本地占位设置行为。

### Frontend / Refactor — P2 认证与通用批次

- 登录页与注册页切换为 `script setup lang="ts"`，表单项统一使用 Naive `path` 与 `FormRules`，保留登录重定向、记住我、注册后按角色跳转和教师激活码注册契约。
- 注册页角色选择改为语义化按钮，密码强度、二次密码和教师激活码校验均由 Naive 表单规则触发；登录页忘记密码入口改为按钮语义，避免 `javascript:` 链接。
- 403 页面切换为 TypeScript 并收敛到 Fluent 主题变量，移除浅色红色硬编码背景；认证布局、空布局、侧栏、课程切换器、用户菜单、PageHero 与 SectionCard 补齐 TypeScript props。
- `AppFeedbackProvider` 与 `utils/feedback.ts` 已核实为直接接入 Naive message/dialog/notification/loading-bar，不依赖旧适配层。

### Frontend / Refactor — P2 教师端批次

- 教师端设置、课程列表、班级列表、课程编辑、仪表盘、资源管理、题库管理、考试管理、知识图谱管理、学生画像与两个详情页完成原生 Naive UI 迁移，旧表格列、旧弹窗、旧 `v-loading`、旧图标兼容导入和危险按钮旧语义在 `views/teacher` 清零。
- 教师课程、班级和设置 API 补齐 TypeScript 类型，课程/班级列表与资源管理统一接入 `useServerTable`，上传导入流程按 Naive `UploadFileInfo.file` 语义提取真实文件对象。
- `ClassDetailView.vue` 与 `CourseDetailView.vue` 拆分为 `views/teacher/class-detail/`、`views/teacher/course-detail/` 子组件和 composable，主文件分别降至 102 行与 109 行。

### Frontend / Refactor — P2 学生端基础批次

- 学生仪表盘、课程选择、个人设置、班级列表、班级详情、资源列表、学习画像、作业列表、反馈报告和设置页加入班级卡完成原生 Naive UI 迁移，P2-5 范围内旧 `v-loading`、旧 `n-dialog`、旧默认 `v-model`、旧 `n-option`、兼容图标导入和危险按钮旧语义清零。
- 新增 `views/student/studentViewUtils.ts` 以及 `dashboard/`、`course-select/`、`settings/` 子目录 composable，统一学生端基础页的动态 payload 收敛、课程选择、仪表盘聚合和设置页表单逻辑。
- `DashboardView.vue`、`CourseSelectView.vue`、`SettingsView.vue` 拆分后主文件分别降至 212、157、230 行；选课页样式拆到 `CourseSelectView.css`，仪表盘与班级列表改为 CSS grid，不再依赖适配层 `n-row/n-col/n-container`。

### Frontend / Refactor — P2 学生端复杂页批次

- 测评中心、知识/能力/习惯评测、测评报告、知识图谱、学习路径、任务学习、作业中、AI 助手和 Agent 学习相关学生复杂页完成原生 Naive UI 迁移，`views/student`、`components/agent`、`components/knowledge` 范围旧 `v-loading`、默认 `v-model`、`n-row/n-col`、`:icon`、兼容图标导入和危险标签旧语义清零。
- `TaskLearningView` 改为 `n-spin` + CSS grid 布局，AI 助手抽屉改用 `n-drawer-content`，阶段测试与聊天输入统一使用 `v-model:value`；图谱详情抽屉、路径页操作按钮和考试提交入口同步换成 Naive 原生 `placement/width/text/secondary` 语义。
- 学生反馈报告与画像页遗留的 `n-tag effect="plain"` 改为 `:bordered="false"`，题型/难度模型返回给 Naive Tag 的错误状态统一为 `error`。

### Frontend / Refactor — P2 适配层删除

- 删除 `frontend/src/plugins/naive-element-adapter.js` 与 `frontend/src/theme/element-icons.ts`，`main.ts` 不再安装 Element 风格运行时适配层，也不再全量全局注册兼容图标名。
- 全局复扫旧 `v-loading`、默认 `v-model`、`n-row/n-col/n-container`、旧危险类型、按钮 `:icon`、标签 `effect` 和兼容图标导入，除真实 `n-dialog-provider` 外已无适配层依赖入口。
- 顺手修复管理员仪表盘漏网 `n-row/n-col`，改为本页 CSS grid；删除适配层后 `naive-ui` 产物从 1,017.42 kB / gzip 275.89 KiB 降至 386.71 kB / gzip 113.69 KiB。P2-7 要求的 git tag 因本批尚未提交，需提交后再打。

### Backend / Tooling — 浏览器巡检参数透传

- `tools.py browser-audit`、CLI parser 与交互菜单同步透传 `theme` / `viewport`，便于从后端工具入口直接运行暗色和移动端巡检。

### Validation

- 已通过 `npm run lint`。
- 已通过 `npm run test`。
- 已通过 `npm run typecheck`。
- 已通过 `npm run build` 与 `ANALYZE=1 npm run build`。
- 已通过登录页亮/暗主题 Playwright smoke，确认主题变量、`html.dark` 和控制台错误断言正常。
- 已通过认证页主题切换 Playwright smoke，确认亮色/暗色按钮会更新主题偏好且无控制台错误。
- 已通过 P1-5 浏览器 smoke：登录页主题控件点击后即时更新 `html.dataset.theme` / `html.dark`，学生画像、图谱和 AI 路由在未登录状态下正常重定向且无控制台错误。
- 已通过 P2-1 浏览器 smoke：未知路由渲染 404，未登录访问激活码管理按守卫重定向到登录页且无控制台错误。
- 已通过 P2-2 浏览器 smoke：未登录访问 `/admin/dashboard`、`/admin/users`、`/admin/logs`、`/admin/settings` 均按守卫重定向登录页，控制台 0 warning / 0 error。
- 已通过 P2-3 浏览器 smoke：登录空提交触发用户名/密码必填，注册空提交、密码强度、二次密码和教师激活码校验触发正确，`/403` 正常渲染；新标签页重载后控制台 0 warning / 0 error。
- 已通过 P2-4 浏览器 smoke：未登录访问 `/teacher/courses`、`/teacher/classes`、`/teacher/resources`、`/teacher/questions`、`/teacher/exams`、`/teacher/knowledge`、`/teacher/settings` 均按守卫重定向登录页，控制台无 `console.error` / `pageerror`。
- 已通过 P2-5 浏览器 smoke：未登录访问 `/student/dashboard`、`/student/course-select`、`/student/settings`、`/student/classes`、`/student/classes/1`、`/student/resources`、`/student/profile`、`/student/exams`、`/student/feedback/1` 均按守卫重定向登录页，控制台 `error` 为 0。
- 已通过 P2-6 浏览器 smoke：未登录访问 `/student/assessment`、`/student/assessment/knowledge`、`/student/assessment/ability`、`/student/assessment/habit`、`/student/assessment/report`、`/student/knowledge-map`、`/student/learning-path`、`/student/task/1`、`/student/exam/1`、`/student/ai-assistant`、`/student/agent-learning` 均按守卫重定向登录页，控制台 `error` 为 0。
- 已通过 P2-7 浏览器 smoke：`/login`、`/register`、`/403`、未知路由可渲染，未登录访问 `/admin/dashboard`、`/teacher/courses`、`/student/assessment`、`/student/knowledge-map`、`/student/task/1`、`/student/agent-learning` 均按守卫重定向登录页，控制台 `error` 为 0。
- 已通过 `uv run python manage.py check`。

## 2026-06-07

### Backend / LLM — DeepSeek V4 调用参数规划与配置收敛

- LLM 默认全面转向 DeepSeek V4 调用策略，按任务在 `deepseek-v4-pro` 与 `deepseek-v4-flash` 间选择；运行时配置收敛为统一 OpenAI 兼容网关 `LLM_API_KEY`、可选 `LLM_BASE_URL` 和 `LLM_LOW_REASONING_MODE`，不再从 `.env` 读取其它厂商专用 Key、全局模型名或全局思考参数。
- `LLMService` 新增调用级参数规划：画像、路径、反馈报告、KT 分析和 Agent 编排按内置策略使用 Pro 并启用 DeepSeek `thinking` 与 `reasoning_effort`，GraphRAG、聊天、资源推荐和题目选择等低延迟链路默认使用 Flash 并关闭思考。
- 低思考/加速模式开启后会强制所有调用使用 Flash 并关闭思考；代码层仍保留其它 OpenAI 兼容模型名的识别能力，但统一复用 `LLM_API_KEY` 与 `LLM_BASE_URL`。

### Backend / KT — 题目级在线模型业务调用契约修正

- KT 业务历史统一支持 `knowledge_point_ids` 并在送入 MEFKT 前折叠按知识点展开的相邻记录，保留每题一次的题目级交互，同时不吞掉同题重复练习的时序信号。
- 知识测评、学生端初测、路径生成/刷新、画像刷新、阶段测试、节点小测、作业提交和反馈报告生成均显式携带 `course_id`、题目级 `question_id` 历史与合理的目标知识点集合。
- 作业提交与反馈报告生成在统计回退时只写回本次有直接证据覆盖的知识点，真实 `mefkt_question_online` 输出仍可保留题图推断结果。

### Backend / API — A3 Agent 学习包、路径绑定与反馈闭环

- 新增学生端 Agent 学习包能力：`/api/student/agent/learning-package` 生成进度事件、质量报告、资源列表和路径绑定建议。
- 新增 `/api/student/agent/apply-to-path`、运行详情、资源列表、资源反馈、运行完成和效果摘要接口，生成资源可写入 `GeneratedLearningResource.metadata` 与 `NodeProgress.extra_data`。
- 新增 `AgentQualityGuard`，校验资源标题、正文、类型、证据和结构；证据为空时返回 warnings，不伪造来源。
- `ai_services.tests` 新增 A3 学习包、路径绑定、运行查询、反馈和效果摘要回归覆盖。

### Frontend — 学生端个性化智能体主流程页

- 新增 `/student/agent-learning`，提供画像输入、资源类型选择、资源包生成、Agent 时间线、质量分、路径绑定建议、资源卡片、证据抽屉、反馈面板和效果摘要。
- 新增 `frontend/src/api/student/agent.ts` 和 `components/agent/*`，对接 A3 Agent API 并保持 Naive UI + Fluent 2 风格。

### Docs / OpenAPI — A3 参赛文档包与接口契约

- 新增 `docs/a3/` 专题文档包，覆盖 PRD、架构、多智能体、课程知识库、API、部署验收、演示脚本、测试矩阵和 AI 工具/开源合规说明。
- OpenAPI 新增学习包、路径绑定、运行详情、资源反馈和效果摘要 schema 与路径，`docs/api.yaml` 已重新打包。
- 根 `README.md`、`docs/README.md`、`docs/使用说明.md` 同步新增 A3 文档入口、学生端页面和 Agent API 概览。

### Validation

- 已通过 `uv run python manage.py check`。
- 已通过 `uv run python manage.py makemigrations --check --dry-run`。
- 已通过 `uv run python manage.py test ai_services.tests --verbosity 2`。
- 已通过 `npm run typecheck` 与 `npm run build`。
- 已通过 `npx @redocly/cli lint adaptiveedu@v1` 与 `npx @redocly/cli bundle adaptiveedu@v1`。

## 2026-06-05

### Backend / API — A3 Agent 最小后端闭环

- `ai_services` 新增 A3 Agent 数据底座：`AgentRun`、`ProfileDialogTurn`、`GeneratedLearningResource` 与 `GeneratedResourceFeedback`，用于记录画像对话、智能体轨迹、生成资源、证据来源和后续反馈。
- 新增学生端 `/api/student/agent/profile-dialog` 与 `/api/student/agent/generate-resources`，分别支持对话式画像抽取和至少 5 类个性化学习资源生成；无 LLM Key 时使用规则与模板兜底，并保留 evidence / warnings。
- OpenAPI 源文件新增 Agent 路径与 `AgentRun`、`AgentTraceItem`、`ProfileDialogResult`、`GeneratedLearningResource` schema；`docs/使用说明.md` 与 `docs/README.md` 同步新增入口说明。

### Frontend / UI — Naive UI + Fluent 2 迁移收尾

- 前端 UI 依赖已从 Element Plus 迁移到 Naive UI + `@vicons/fluent`，`main.ts` 改为注册 Naive 兼容适配层、Fluent 图标兼容名和全局反馈桥。
- `naive-element-adapter` 补齐过渡期 `v-loading`、旧布局标签、表格列、分页、表单和日期选择兼容，减少批量迁移后的浏览器运行时告警。
- 本地三端浏览器巡检覆盖学生、教师、管理员核心页面；学生任务页的 `networkidle` 等待会受慢 AI 节点介绍请求影响，但页面主体可渲染。

## 2026-05-28

### Backend / Frontend / Docs — OpenAPI 5xx 巡检修复

- 修复 OpenAPI 真实 HTTP 巡检暴露的 6 个 5xx：画像刷新课程外键错误、教师班级学生画像旧字段访问、教师资源 multipart 知识点单值解析、能力重测与知识图谱问答装饰器互调异常均改为稳定的业务响应。
- 能力评测入口统一校验可选课程 ID，非数字或不存在课程返回 400；教师资源创建支持 multipart 重复知识点字段，资源变更后的课程 RAG 索引刷新改为提交后后台触发，避免资源接口被索引重建阻塞。
- 教师班级学生画像列表支持传入 `course_id` 明确多课程班级的画像上下文；资源更新显式传空知识点列表时可清空既有关联。
- 资源创建和更新会先校验知识点 ID 格式及课程归属，非法知识点入参返回 400，不再透传到多对多关联写入形成 500。
- 学生知识点详情默认不再构造 GraphRAG 证据，仅在显式 `include_graph_rag=true` 时启用增强；前端知识点详情 API 同步默认传 `false`，避免详情页被慢链路阻塞。
- 学习节点 AI 资源接口默认使用课程内资源快速推荐，不触发 LLM 或外部搜索；底层 RAG 服务保留显式 `use_llm=True` 的智能推荐能力。
- `docs/API端点测试报告.md` 已更新为最终巡检结果：225 个 OpenAPI operation 全部命中文档化响应，0 个 5xx，0 个请求异常，0 个未文档化状态。

### Docs / API — OpenAPI 端点真实 HTTP 巡检

- 新增 `docs/API端点测试报告.md`，基于本地后端、`pg-bootstrap` 样例库和学生/教师/管理员账号，对 `docs/api.yaml` 中 225 个 OpenAPI operation 逐项发起 HTTP 请求并记录状态、角色、参数、耗时和响应摘要。
- 根据巡检结果补齐 OpenAPI 契约中的常见真实响应状态，包括注册 `201`、刷新令牌 `401`、参数校验 `400`、权限不足 `403` 和资源不存在 `404`。
- `README.md`、`docs/README.md` 与 `docs/使用说明.md` 同步新增 API 端点测试报告入口，便于联调和验收时对照接口运行态表现。

## 2026-05-27

### Docs / API — OpenAPI 目录结构重写

- `docs/openapi/openapi.yaml` 改为显式列出真实接口 URL，并逐项 `$ref` 到 `docs/openapi/paths/` 下的业务模块路径项。
- `docs/openapi/paths/*.yaml` 的顶层键由完整 URL 调整为语义键，便于入口文件集中维护真实路由映射。
- 通用参数和通用响应分别汇总到 `docs/openapi/components/parameters.yaml` 与 `docs/openapi/components/responses.yaml`，schemas 继续按单文件维护。
- 修正根 `README.md`、`docs/README.md` 和 `docs/使用说明.md` 中指向当前检出不存在文件的文档索引。

## 2026-05-15

### Backend / Frontend / Docs — 学生端知识点详情跳过 GraphRAG 证据

- 学生端知识点详情接口新增 `include_graph_rag` 查询参数；前端在知识图谱页和 AI 助手检索后的知识点点击详情中统一传 `false`，不再触发 GraphRAG 证据构造。
- 学生知识图谱详情抽屉移除 `GraphRAG 证据` 区块，AI 助手消息也不再展示来源证据标签，但提问问答链路仍保持 GraphRAG。
- OpenAPI 文档同步补充该查询参数，避免接口契约与前端调用方式不一致。

### Backend / Tools — 机器学习导论初始评测扩充

- `backend/tools/testdata.json5` 中 `机器学习导论` 的初始评测题库扩充到 50 题，并将课程配置中的初始评测题量同步调整为 50。
- 新增题目仅绑定现有 `ml_intro`、`ml_supervised` 和 `ml_eval` 知识点，不引入新的导入或接线逻辑。

## 2026-05-14

### Docs / License — 迁移到 AFL-3.0

- 项目源代码许可证从 MIT License 迁移为 Academic Free License version 3.0（AFL-3.0）。
- 根 `README.md`、`docs/README.md` 与前后端包元数据同步更新许可证声明。
- 根 `README.md` 补充非代码资产授权边界，明确课程资源、论文、演示素材、媒体文件、数据集和第三方素材不随源代码许可证自动授权。

### Backend / Tools — student1 内置快照补全

- `preset-student1-demo-snapshot` 改为完全使用脚本内置的 student1 大数据桌面快照，运行时不再读取桌面 HTML、课程资源 Excel 或外部快照文件。
- 内置 50 道初始评测题的题干、选项文本、学生答案、正确答案、正误状态、解析和知识点绑定，并保持 80 分、答对 40 / 50 题的初测结果。
- 内置 74 个知识点掌握度、学习画像总结、薄弱环节、AI 学习建议和完整反馈报告文本，避免模板兜底总结覆盖桌面展示内容。
- 学习路径改为 9 个显式节点快照，前 8 个节点完成、最后阶段测试为当前激活节点，并在课程配置中记录快照版本、题目数、掌握度数、路径节点数和完成节点数。

## 2026-05-13

### Backend / KT — MEFKT 初测题目级历史与大数据内容绑定

- 知识测评提交现在会把无知识点绑定但有题目 ID 的作答一并传入 MEFKT，并持久化为 `knowledge_point=null` 的初始答题历史，避免题目级在线模型只看到少量已绑定题。
- 知识测评结果轮询优先返回本次 `AssessmentResult` 掌握度快照，不再把异步路径/画像刷新补出的课程全量 0.40 基线混入初测报告。
- 新增 `bind_course_content` 管理命令，可按题干、资源标题和课程知识点为“大数据技术与应用”等课程补齐题目/资源/知识点绑定，并可同步补齐既有初始评测历史。
- `bind_course_content` 增加既有知识测评结果快照刷新能力，后补绑定后可重算旧 `AssessmentResult` 中的题目知识点和掌握度快照。
- 初测融合在真实 MEFKT 输出下提高单题知识点的 KT 权重，避免一题对错继续被固定压到 28% / 61% 附近。
- `bootstrap-course-assets` 导入演示课程资产时会自动写入题目/资源与知识点绑定，避免新建演示库还需要额外执行绑定修复命令。
- 学习路径生成和学习者画像刷新现在会保留初始知识测评的直接作答证据，避免异步 KT 刷新把 `KnowledgeMastery` 覆盖成 MEFKT 原始 0.5 附近的平坦分布。
- `bootstrap-course-assets` 和 `pg-bootstrap` 的课程资源导入收尾曾解析桌面的测评报告、学习画像、学习路径 HTML 及 `_files` 资源目录，为 `student1` 的“大数据技术与应用”自动补齐知识测评结果、初始答题历史、知识点掌握度、画像门禁状态和学习路径；该外部解析路径已在 2026-05-14 改为脚本内置快照。
- 新增 `preset-student1-demo-snapshot` 工具命令，可在不重新导入课程资产的情况下单独重放桌面快照预置。

### Backend / Tools — 删除答辩预置代码与命令入口

- 删除 `common/defense_demo/`、`tools/rebuild_demo/`、`tools/db_demo_preset/`、答辩阶段测试提交流程、答辩预置测试和答辩课程导入包生成工具。
- `tools.py` 不再提供 `rebuild-demo-data`、`generate-demo-course-archive`、`prepare-defense-demo` 或 `simulate-defense-demo`；普通 `create-test-data`、`pg-bootstrap`、`bootstrap-course-assets` 与 `browser-audit --scenario audit` 保留。
- 学习路径、节点完成/跳过、知识点介绍、资源推荐和阶段测试提交均移除固定答辩分支，回到基于掌握度、知识点关系、GraphRAG/RAG 和标准阶段测试的真实链路。
- 基础账号、班级、邀请码和学生默认入班关系继续由 `backend/tools/testdata.json5` 创建；`student1` 默认加入所有基础班级的行为保留。
- `大数据技术与应用` 的知识点、题库和资源统一通过 `backend/tools/自适应学习系统-课程资源` 导入，基础种子不再为该课程额外写入内联课程内容。

### Frontend — 学生设置页新增邀请码入班

- `/student/settings` 新增“加入班级”卡片，复用 `POST /api/student/classes/join`。
- 加入成功后刷新用户信息、课程列表和课程缓存，保证课程选择、我的班级和顶部课程上下文立即读取最新班级关系。
- 前端浏览器巡检入口移除答辩专用场景，保留普通 `audit`、`prepare-demo` 和 `simulate-demo` 场景。

### Frontend — 学生画像与 AI 助手页面布局修正

- `/student/profile` 的能力画像与知识掌握度首行卡片在桌面并排布局下固定等高，能力画像内部图表和洞察区收紧宽度约束，避免内容撑出卡片形成横向滚动。
- 画像总结中的学习优势与薄弱环节改为匹配总结区域的单列满宽展示。
- `/student/ai-assistant` 移除顶部命令卡片，图谱增强问答标题旁不再显示“流式输出”相关空闲状态文案。

### Frontend / Backend — 学生端 AI 流式降级兜底

- `/ws/student/ai/chat` 在已完成 GraphRAG 计划构建但模型流式无输出或生成异常时，会发送计划内 `fallback_reply` 的 `chunk` 与 `done(streamed=false)`，保留来源、命中知识点和模式元数据；只有计划构建失败才复用 HTTP 完整回答链路。
- 学生端 AI 助手页与学习节点侧边 AI 问答在 WebSocket 建连、发送或异常关闭且尚未收到有效回答时，会自动切换到 `/api/student/ai/chat` HTTP 降级，不再优先展示泛化连接失败文案。

## 2026-05-12

### Backend / Repository Hygiene — 代码目录结构收口

- 删除代码文件中批量生成的 `维护意图`、`边界说明`、`风险说明` 模板注释，保留实际业务注释和文档变更记录。
- 将大解耦后平铺的同前缀模块收口为包目录，包括 `common/defense_demo/`、`tools/api_regression/`、`tools/question_import/`、`tools/kt_synthetic/`、`tools/db_demo_preset/`、`tools/mefkt/`、`tools/exam_sets/`、`tools/rebuild_demo/` 与 `learning/stage_test/`。
- 继续按业务边界整合各后端模块：`assessments` 收口到 `api/`、`entities/`、`services/`、`defaults/`，`courses`、`exams`、`knowledge`、`learning`、`users` 按角色 API、领域服务、报告、路径、画像和认证子包拆分实现文件。
- `ai_services`、`platform_ai/rag`、`common` 与 `logs` 的横铺实现文件收口到 KT、LLM、MEFKT、Path、Student GraphRAG、Neo4j、HTTP、domain、runtime 等子包，原公共导入路径保留轻量兼容入口。
- `ai_services/tests` 按 KT、LLM、search、student 与 Student GraphRAG 夹具继续收口，纯测试夹具不再使用 `test_*.py` 文件名，减少 Django 测试发现噪声。
- 保留原有聚合入口和学生端阶段测试路由导出，避免上层 API、CLI 与测试调用方感知内部目录调整。
- 删除后端各 Django app 根目录下已废弃的 `views.py` 兼容入口和旧 support 兼容文件，URL 层改为直接引用实际 API / service 子模块。
- 将 `logs` 应用的 `0001_initial` 与 `0002_alter_operationlog_module` 合并为 squashed 初始迁移，保留 `replaces` 映射以兼容已应用旧迁移的数据库。

### Backend / KT — 学生端初始评测掌握度写回修复

- 学生端 `/api/student/assessments/initial/submit` 初始评测提交入口改用统一弱先验基线，不再按裸正确率把小样本知识点压到少数固定掌握度。
- 初始评测 KT 修正现在复用 MEFKT 来源判定：只有真实 MEFKT 输出可以写入未直接作答的已发布知识点，统计/default 回退只更新有答题证据的知识点。
- 初始评测提交在 KT 空结果或异常降级时也会统一施加前置知识点约束，避免后续路径与画像读取到前置薄弱但后置过高的掌握度。

### Backend / Demo Data — 预置数据真实 URL 与链路记录

- 测试数据与演示账号邮箱从 `example.com` 占位域切换到 `edu.qintsg.xyz`，课程种子资源补充 Hadoop、Spark、scikit-learn、D3、ECharts 与 Tableau 等真实文档入口。
- `create-test-data` 的课程资源兜底 URL 改为 `https://edu.qintsg.xyz/resources/...`，避免重新导入时继续生成 `example.com` 占位资源。
- 重新全量导入开发库并使用空学生账号完成大数据课程初始评测、学习路径推进与 GraphRAG 问答，链路记录和数据库快照保存在本地 `output/` 目录。

### Docs / Repository Hygiene — 清理旧专题文档

- 删除已不再维护的安装、部署、维护、GraphRAG、MEFKT、LangChain、大模型接入、答辩执行清单和旧 PPT 专题材料，文档目录收口到使用说明、演示数据、OpenAPI 契约、变更记录和论文材料。
- 根 `README.md`、`docs/README.md` 与 `docs/使用说明.md` 同步移除已删除文档入口，避免保留导航指向不存在的旧文件。

### Docs / API — 模块化 OpenAPI 契约重构

- 新增 `docs/openapi/` 模块化 OpenAPI 文档树，入口 `docs/openapi/openapi.yaml` 仅保留全局信息、tag、security 与 `$ref` 汇总。
- 按后端 `urls.py`、view、support、serializer 与 model 人工逐项整理认证、用户画像、课程班级、知识图谱、测评、学习路径、作业考试、AI / KT、日志和公共菜单接口，不复用旧 `docs/api.yaml` 或已删除的 Markdown API 文档作为接口来源。
- 新增 `redocly.yaml`，使用 Redocly CLI 校验模块化契约并打包生成 `docs/api.yaml`。
- `docs/README.md` 与 `docs/维护说明.md` 同步更新 API 契约源、打包产物和维护命令。

## 2026-05-11

### Backend / KT — 初始评测掌握度异常聚集修复

- 修复初始知识评测后掌握度大量集中在 25% / 30% / 50% 左右的问题，KT 统计回退统一使用初测弱先验基线，不再硬编码旧 0.25 默认值。
- 学习路径生成、手动路径刷新与学习者画像刷新现在优先保留真实 MEFKT 推断结果；只有真实 MEFKT 输出可推断未直接作答知识点，统计/default 回退只更新有答题证据的知识点。
- 新增 `repair_initial_mastery` 管理命令，用于按初测作答历史与 MEFKT 预测修复开发库中已存在的异常 `KnowledgeMastery` 数据。

### Frontend / Backend — 学生端 AI 流式问答与画像布局优化

- `/ws/student/ai/chat` 新增真实流式优先的学生端 AI 问答链路，WebSocket 现在会发送 `stage`、`chunk` 与包含 `reply / streamed / mode / sources / matched_point / query_modes / key_points` 的 `done` 事件；模型流式不可用时会回退到原完整回答再分块推送。
- `/student/ai-assistant` 与学习节点侧边 AI 问答统一接入共享流式聊天状态机，保留 GraphRAG 来源、命中知识点和 HTTP 降级能力。
- AI助手页调整为更稳定的图谱上下文 + 对话主工作区布局；学习画像页收紧 hero 与指标区，并把能力、掌握度、画像总结和 AI 建议组织为更紧凑的分析网格。
- `docs/大模型接入说明.md` 与 `docs/服务器部署说明.md` 已同步补充 WebSocket 流式协议和 ASGI 长连接排查口径。

### Backend / AI — 学习资源 MCP 切换 Tavily

- 学生端外部学习资源 MCP 从 Exa + Firecrawl 切换为 Tavily Search API，`.env` 只需填写 `TAVILY_API_KEY`。
- Tavily 未配置、请求失败或没有返回有效结果时，会保持课程内资源推荐，并继续回退到当前模型提供方的联网推荐链路。
- `backend/config.ini`、`backend/.env.example` 与大模型接入说明已同步删除 Exa / Firecrawl 配置口径。

### Docs / Repository Hygiene — 仓库整理与文档补全

- 删除旧版 `docs/API.md`，API 契约统一收口到 `docs/api.yaml`。
- `.gitignore` 补充本地代理、Playwright、Python 缓存、`.oms/`、`AGENTS.md`、`DESIGN.md`、`AGENT_TODO.md`、`requirements*.txt` 与通用 `node_modules/` 规则，防止本地产物重新进入版本库。
- 清理本地 `frontend/node_modules/` 与空目录，保留可重新生成的依赖产物和缓存不入库的维护口径。
- 根 `README.md`、`docs/README.md`、`docs/安装说明.md` 与 `docs/使用说明.md` 已同步项目元信息、资助声明、API YAML 入口、启动命令和维护边界。
- 新增 `docs/维护说明.md`、`STYLE.md` 与 MIT `LICENSE`，补齐后续维护、风格和许可说明。

## 2026-05-09

### Backend / Demo Data — 数据导入与状态检查修复

- 测试数据导入在问卷配置为空数组时会显式写入内置习惯问卷和能力评测默认题，避免 `db-check` 与首次访问接口的懒初始化状态不一致。
- `neo4j-status` 改为读取当前 Neo4j 统计契约中的 `node_count` / `relation_count`，命令行输出与学生端知识图谱接口返回保持一致。

### Backend / API Regression — 教师、学生与管理员链路修复

- 教师端作业创建规范化不再把省略的 `start_time`、`end_time`、`target_class` 写成 `null`，并补强回归脚本中的作业时间窗与班级载荷。
- 学生端 AI / RAG 回归脚本补齐 `node-intro` 所需课程与知识点上下文，并给长耗时 AI / GraphRAG 接口使用更合理的超时预算。
- 公开 API 全量回归重新接入已有临时数据清理链路，避免测试结束后留下 `[API回归]` 课程、班级、题目、作业、邀请码或用户。
- 管理员创建和导入用户时会把空 `email` / `phone` 统一落为 `NULL`，重复非空联系方式返回用户可读 `400`，避免唯一索引异常变成 `500`。
- 管理员激活码生成响应补充 `codes[].id`，使前端和回归工具能直接定位新建激活码。
- 新增回归测试覆盖默认问卷种子、Neo4j 统计字段、教师端作业创建可选字段，以及管理员用户空邮箱与重复邮箱边界。

### Backend / Student Regression — 学生端回归修复

- 学生画像测试与后端注释统一切换到 `/api/student/profile*`，旧 `/api/profile*` 路径不再被日志模块或测试用例保留为兼容入口。
- 学生端知识图谱旧版曾在 Neo4j 空图时使用事务库数据补图；当前 P7-6 已废止该行为，空图返回空 Neo4j 图。
- 考试提交反馈中的 KT 分析会在模型结果缺少 `answer_count` 时使用本次有效答题历史数量兜底，保证报告上下文稳定展示。
- 学习路径刷新在已完成知识点重新跌破补强阈值时，会为该知识点保留补强节点配额；前置掌握度约束也会覆盖 KT 预测中出现但未发布的知识点。
- 新增回归测试覆盖旧画像路径删除、旧版知识图谱补图行为、KT `answer_count` 兜底、路径上限下补强节点重插入、未发布知识点前置约束和邀请码纯数字随机值边界。

## 2026-05-02

### Backend / Tooling — uv 环境管理

- 后端依赖从 `requirements.txt` 迁移到 `pyproject.toml` 与 `uv.lock`，由 `uv sync` 创建和更新 `backend/.venv`。
- README、安装说明、使用说明、演示说明、服务器部署说明与内置接口文档中的后端命令同步为 `uv sync` / `uv run python ...`。
- 移除仓库内旧版 `requirements.txt`，依赖版本以锁文件为准。

### Quality — 报告评分权重与高扣分模块解耦

- 拆分 MEFKT 在线运行时、学习路径节点计划、阶段测试提交、题库导入、知识图谱学生端视图与浏览器审计脚本，保留原入口兼容导出。
- 拆分考试反馈报告生成、教师端题库视图、GraphRAG Text2Cypher 降级查询与课程图社区报告构建逻辑，降低长函数和跨职责耦合。
- 补强后端函数/类级维护意图、边界和风险说明注释，提升默认评分口径下的文档覆盖质量。
- 移除仓库内本地评分配置与生成报告产物，避免将一次性质量报告继续纳入版本库维护。

### Backend / AI — LangChain Agent GraphRAG 工具拆分

- 拆分 LangChain agent 的 JSON 解析、消息提取与 GraphRAG 工具载荷构建逻辑，保留原 `agent_support` 兼容导出入口。
- 修复 `query_course_graphrag` 工具误调用旧私有 helper 名称的问题，确保 Agent 能按课程或知识点拉取 GraphRAG 证据。

### Backend / AI — KT 仅保留 MEFKT

- 移除旧版 DKT 训练、推理、CLI 命令与模型目录，KT 服务默认只启用 `mefkt`。
- 公开训练数据从 `backend/models/DKT/KTDataset/` 迁移到 `backend/models/MEFKT/public_datasets/`，MEFKT 默认训练与状态命令保持可用。
- `backend/.env.example`、`docs/API.md`、`docs/api.yaml` 与 MEFKT 说明文档同步为 MEFKT-only 配置口径。

## 2026-04-30

### Frontend / Backend — 学生端加入班级入口

- 学生端课程选择空态新增“加入班级”入口，新学生可先用教师邀请码入班，再选择班级发布课程。
- “我的班级”页放行未选课访问，并在加入或退出班级后刷新用户课程上下文。
- `POST /api/student/classes/join` 与 `GET /api/student/classes` 统一返回班级摘要和已发布课程列表，兼容无默认课程但已发布课程的班级。
- 教师端班级详情页新增邀请码管理面板，可配置有效期和使用次数、复制邀请说明、查看使用状态并删除旧邀请码。
- 学生端课程选择改为按“课程 ID + 班级 ID”识别选项，修复同一课程在多个班级中出现时会被同时选中的问题。

### Backend — 学生端推荐资源 MCP

- 学习节点推荐资源新增自研内部资源 MCP 工具，统一召回节点绑定、知识点绑定和课程内文本匹配资源。
- 外部推荐资源优先接入 Exa 语义搜索，并可用 Firecrawl 抓取正文摘要；未配置外部密钥时保留原 LLM 联网推荐兜底。
- `backend/config.ini` 与 `backend/.env.example` 新增 `RESOURCE_MCP_*`、`EXA_*`、`FIRECRAWL_*` 配置项。

## 2026-04-28

### Backend / AI — DeepSeek v4 Flash 非思考模式

- 默认 LLM 模型调整为 `deepseek-v4-flash`，并保持 `LLM_REASONING_ENABLED=false` 与 `LLM_EXTRA_BODY_JSON={"enable_thinking":false}`，确保继续使用非思考模式。

### Backend / Learning — 本地课程资源推荐兜底

- 学习节点资源推荐在节点/知识点未直接绑定资源时，会回退到同课程可见资源，并按资源标题、描述、章节与知识点上下文匹配，避免只返回外部资源或空内部资源。
- 外部学习资源推荐改为调用 DeepSeek / 当前模型提供方的原生联网搜索能力，并随请求透传 `enable_search=true`；不再先通过后端 `web_search_service` 脚本抓取候选资源。

### Backend / Demo Data — 课程资源初始评测题量对齐

- 课程资源导入完成后会把 `Course.initial_assessment_count` 同步为真实初始评测题数，避免前端仍按旧默认题数展示。
- `student1` 与答辩演示预置会优先复用课程资源导入的初始评测题，不再把演示状态固定到 3 道或 6 道兜底题。
- `COURSE_RESOURCES_DIR` 配置不可用时，批量导入会回退到代码内置课程资源目录，降低生产 `.env` 中文路径乱码导致导入出错的风险。

## 2026-04-27

### Deploy — 双域名生产部署与同源反代收口

- 后端已部署到 `47.103.44.104`，使用 `adaptive-edu.service` 运行 Daphne ASGI，后端本机 Nginx 代理到 `127.0.0.1:8000` 并托管 `/media/`、`/static/`。
- 前端已重新部署到 `106.14.209.7` 的 1Panel OpenResty 站点，`edu.qintsg.xyz` 与 `edu.qintsg.cn` 均通过同源 `/api/`、`/ws/`、`/media/`、`/static/`、`/health/` 访问后端。
- `frontend/src/api/backend.ts` 改为生产默认同源，避免 `edu.qintsg.cn` 访问时仍固定请求 `edu.qintsg.xyz`。
- `backend/adaptive_edu_api/asgi.py` 调整 Django 初始化顺序，修复 Daphne 启动时 settings/apps 尚未加载导致的失败。
- `backend/.env.example` 与 `docs/服务器部署说明.md` 已补齐 `edu.qintsg.cn`、`47.103.44.104` 和当前生产拓扑说明。

## 2026-04-24

### Backend / AI — DeepSeek v4 默认模型与非思考模式收口

- 后端默认 LLM 提供方调整为 `deepseek`，默认模型调整为 `deepseek-v4-pro`，`backend/config.ini`、`backend/.env.example` 与运行时配置读取逻辑保持一致。
- 新增 `LLM_REASONING_ENABLED`、`LLM_REASONING_EFFORT`、`LLM_EXTRA_BODY_JSON` 配置入口，默认向兼容网关透传 `enable_thinking=false`，避免 DeepSeek v4 / reasoning 类模型把推理片段混入业务 JSON。
- `LLMService` 与 `LangChainAgentService` 共享 reasoning 与 `extra_body` 配置，并在 JSON 解析前剥离 `<think>...</think>` 片段。

### Backend / Frontend — API 错误详情透传与前端提示对齐

- `common.responses` 与 DRF 全局异常处理现在会在保持 `code/msg/data` 旧契约的同时，补充 `error.type` 与 `error.details`，并将字段级错误归一化到 `data.errors`。
- 前端 Axios 客户端新增 `ApiClientError` 与 `extractApiErrorMessage()`，登录页和学生 AI 助手页会优先展示后端返回的具体错误原因。

### Frontend / Local Dev — 开发端口与后端代理可配置

- `frontend/vite.config.ts` 继续默认代理到 `http://127.0.0.1:8000`，新增 `VITE_DEV_PORT` 用于覆盖开发服务器端口，并关闭严格端口占用失败。
- `docs/API.md`、`docs/大模型接入说明.md`、`docs/安装说明.md`、`docs/服务器部署说明.md`、`docs/README.md` 与根 `README.md` 已同步更新。

## 2026-04-08

### Backend / AI — LLM 代理配置与聊天链路快失败

- `backend/adaptive_edu_api/settings.py` 与 `backend/.env.example` 新增 `HTTP_PROXY`、`HTTPS_PROXY`、`LLM_HTTP_PROXY`、`LLM_HTTPS_PROXY` 配置入口，支持将通义千问 / DeepSeek / 豆包 / 智谱 / Kimi 等兼容网关调用统一走代理。
- `LLMService` 现会基于网关协议自动解析合适的代理地址，并在初始化 `ChatOpenAI` 时通过 `openai_proxy` 透传；`LangChainAgentService` 复用同一套代理解析结果。
- `call_type="chat"` 已纳入快失败策略，聊天回退链路不再沿用 120 秒超时 + 默认重试预算，避免无课程上下文问答卡住整条请求。
- `backend/ai_services/tests.py` 新增代理透传与 `chat` 延迟预算回归测试，锁定代理优先级和快失败策略。

### Frontend / Local Dev — 开发代理默认回切 localhost

- `frontend/vite.config.ts` 的开发代理默认后端已回切为 `http://127.0.0.1:8000`，便于本地直接拉起 Django 服务进行联调与页面采样。
- 新增 `VITE_DEV_BACKEND_ORIGIN` 作为开发态可选覆盖入口；若需临时接回 `edu.qintsg.xyz:28000` 或其他远端后端，无需再次改代码。
- `README.md`、`docs/README.md` 与 `docs/服务器部署说明.md` 已同步更新为“本地优先、远端可覆盖”的最新口径。

### Frontend / Deploy — 静态部署默认同域访问并适配 edu.qintsg.xyz

- `frontend/src/api/backend.ts` 现改为生产环境默认使用与静态站点同域的 `/api`、`/media`、`/static`、`/ws`，不再默认把 `dist` 固定直连到某个 IP 或端口。
- 新增 `VITE_BACKEND_ORIGIN` 可选覆盖入口，便于在确需跨域直连其他后端时重新构建前端。
- `frontend/vite.config.ts` 现默认监听 `0.0.0.0:3000`，开发代理目标切换为 `http://edu.qintsg.xyz:28000`，并补齐 `/static` 代理与 WebSocket 代理配置。

### Backend / Deploy — frps 域名接入所需主机、跨域与代理信任配置

- `backend/adaptive_edu_api/settings.py` 新增逗号列表解析工具，并为 `ALLOWED_HOSTS`、`CORS_ALLOWED_ORIGINS`、`CSRF_TRUSTED_ORIGINS` 统一做空白清洗。
- 后端默认开启 `USE_X_FORWARDED_HOST` 与 `SECURE_PROXY_SSL_HEADER`，以适配 `edu.qintsg.xyz` 经 Nginx / frps 转发后的 HTTPS 与主机头识别。
- `backend/.env.example` 与本地 `backend/.env` 已同步补齐 `edu.qintsg.xyz`、`106.14.209.7`、`CSRF_TRUSTED_ORIGINS` 与生产跨域白名单示例，便于直接部署。

### Docs / Deploy — 106 公网入口 + frps + 同域反代部署说明更新

- `README.md`、`docs/README.md` 与 `docs/服务器部署说明.md` 已统一为“`edu.qintsg.xyz` 静态部署 + Nginx 同域反代 frps 28000 上游”的最新口径。
- 部署文档新增 `edu.qintsg.xyz` 的 Nginx 站点示例，补齐 `/api`、`/media`、`/static`、`/ws` 转发与 SPA 刷新回落配置。

## 2026-04-07

### Frontend / Backend / Docs — 用户可见“考试”文案统一为“作业”

- 教师端菜单、课程工作区、仪表盘欢迎语、课程详情统计、设置页和作业管理页的用户可见“考试”文案已统一改为“作业”，并同步调整期中/期末类型标签、发布/删除确认文案与成功失败提示。
- 学生端与教师端相关接口返回消息、AI 反馈摘要兜底文案、反馈报告默认类型，以及班级通知中的“新考试”提示均已改为“作业”口径。
- 作业成绩导出文件名已从 `exam_*.csv` 改为 `homework_*.csv`，并同步更新 `docs/使用说明.md`、`docs/答辩演示执行清单.md` 与 `docs/api.yaml` 中的用户可见描述。

### Docs / Browser Audit — 答辩标准链路切换为 teacher -> student2 -> student

- 新增 `docs/8分钟答辩演示稿.md`，基于当前真实页面与真实演示数据重写 8 分钟讲稿，不再使用 `student1` 作为正式讲解账号。
- 新增 `docs/答辩演示执行清单.md`，补齐现场启动顺序、演练命令、关键页面数据、标准点击顺序与注意事项。
- `frontend/scripts/browser-audit.mjs` 的 `prepare-defense-demo` / `simulate-defense-demo` 场景现已同步改为 `teacher -> student2 -> student`，并在报告中保留 `student2` 的“零轨迹新生入口”截图。
- `docs/README.md`、`docs/演示数据导入说明.md` 已同步更新文档索引与标准答辩口径，明确正式演示不再使用 `student1`。

### Backend / Demo / Testdata — 答辩重建链路补齐 student2~5 新生账号

- `ensure_defense_demo_accounts()` 现会同步确保 `student2~5` 存在，避免答辩重建命令只补齐 `teacher / student / student1` 后仍缺少新生演示账号。
- `ensure_defense_demo_environment()` 新增“仅入班无轨迹”收口逻辑：`student2~5` 会被统一加入答辩班级 `2024级大数据技术1班`，并清空主演示课程下的评测、画像、学习路径、作业与反馈数据。
- `tools/db_management.py` 中 `student1` 预置逻辑已按当前模型重写，现会稳定生成初始评测、能力分、画像摘要、知识掌握度、3 节点学习路径、阶段作业提交与反馈报告。
- 修复 `courses.signals.cleanup_deleted_course_artifacts()` 的信号参数名错误，避免 `rebuild-demo-data` 在清库删课阶段直接崩溃。
- `rebuild_demo_data` 输出摘要现在会显示 `student2~5` 是否已加入答辩班级，便于重建后快速核对“新生账号”是否真的可用。
- `backend/common/tests.py` 新增回归断言，锁定 `student2~5` 在主演示课程中“有班级、无轨迹”的稳定状态。

### Docs — 演示数据导入文档更新

- `docs/演示数据导入说明.md` 已同步更新答辩专用账号表、推荐演示链路和 `rebuild-demo-data` 的真实效果说明。
- `docs/README.md` 新增 `演示数据导入说明.md` 导航，便于后续快速定位演示账号与数据重建方法。

## 2026-04-06

### Frontend / Deploy — 固定后端地址并重打前端包

- 新增 `frontend/src/api/backend.ts` 作为前端生产构建的统一后端入口配置，当前固定指向 `http://127.0.0.1:8000`。
- Axios 主请求、Token 刷新、学生端 AI WebSocket、头像地址、课程资源链接与知识图谱资源链接都已统一走该固定后端入口，不再依赖生产环境同源 `/api` 反向代理。
- `README.md`、`docs/README.md`、`docs/安装说明.md`、`docs/服务器部署说明.md` 已同步改为“开发期仍可用 Vite 代理，生产包改后端地址需修改 `frontend/src/api/backend.ts` 后重新构建”的最新口径。

### Docs / Deploy — 双服务器分离部署文档

- `docs/服务器部署说明.md` 改为面向“`2核4G` 后端 + 数据库 + `1Panel`”与“`2核2G` 前端静态资源服务器”的双机部署方案，明确前端统一入口、后端 `api` 子域、WebSocket 反代和数据库端口边界。
- 文档补充了 `1Panel` 在线安装入口、后端站点反向代理建议、前端 Nginx 转发示例，以及 `backend/.env` 中与双机部署直接相关的关键配置项。
- `docs/README.md` 已同步调整文档导航，突出分服务器部署入口。

### Backend / Docs / Demo — 多提供方 LLM 配置与 Agent-GraphRAG 联动

- `LLMService`、LangChain agent、GraphRAG runtime 与 `install.py` 统一切到同一套多提供方配置入口，新增 `qwen / deepseek / doubao / zhipu / kimi / custom` 支持，并引入 `LLM_PROVIDER`、`LLM_API_FORMAT`、`LLM_REQUEST_TIMEOUT`、`LLM_MAX_RETRIES` 等统一配置项。
- `backend/config.ini` 新增 `[llm]` 与 `[graphrag]` 段，负责保存默认模型、兼容接口格式、请求超时与 GraphRAG 向量参数；`backend/.env` 继续承载敏感密钥与环境级覆盖值。
- `LangChainAgentService` 新增课程级 `query_course_graphrag` 工具，并让 `lookup_course_context` 在知识点场景附带 GraphRAG 摘要，实现“不增加前端操作复杂度”的 Agent + GraphRAG 联动。
- 演示数据预置新增 AI 助手示例提问脚本，`rebuild_demo_data` 输出会直接打印推荐问句，便于现场验证图谱关系问答、课程证据追问和课程级学习建议链路。
- `docs/大模型接入说明.md`、`docs/LangChain智能体说明.md`、`docs/GraphRAG实现说明.md`、`docs/安装说明.md` 已同步更新为新的多提供方与联动口径。

### Tooling / Install — Windows 一键安装兼容性补丁

- `install.py` 现在会在 Windows 下将 `npm`、`npx` 自动解析到真实的 `*.cmd` / `*.bat` / `*.exe` 路径，避免 `subprocess` 调用前端安装链路时触发 `FileNotFoundError`。
- 基于保留现有 `backend/.env` 的真实安装回归已重新跑通：后端依赖安装、`migrate`、`collectstatic`、`manage.py check`、`tools.py diagnose`、前端 `npm install`、Playwright Chromium 安装与 `npm run build` 均完成验证。

### Frontend / Tooling / Docs — 前端 `.env` 支持移除与后端运行配置补齐

- 前端 API、媒体资源与学生端 AI WebSocket 统一改为同源相对路径访问，本地开发完全依赖 `frontend/vite.config.ts` 代理 `/api`、`/media`、`/ws`。
- `install.py` 不再生成 `frontend/.env.local`，并补齐 `KT_DKT_META_PATH`、`COURSE_RESOURCES_DIR` 等后端真实运行配置项。
- `backend/.env` 与 `backend/.env.example` 同步补齐 GraphRAG、DKT 元数据和课程资源目录配置，并移除未接线的提供方专用 URL 示例项。
- `README.md`、`docs/README.md`、`docs/安装说明.md`、`docs/服务器部署说明.md` 全部改为“开发期靠 Vite 代理、生产期靠同域反向代理”的统一口径。

### Backend / Demo — 演示账号预置数据补齐

- `defense_demo.py` 现在会同时为 `student1` 与 `student` 补齐完整的初始评测、画像摘要、掌握度、学习路径和阶段测试相关预置，不再只有主演示账号具备完整学习闭环。
- 预热账号 `student1` 的学习路径会直接落到“已完成阶段测试、已生成反馈、已解锁后续节点”的稳定状态，可直接用于教师端或学生端演示切换。
- 演示答题历史改为可重复执行的幂等写入，重复运行演示环境补齐流程时不会继续堆积同一批 `practice / exam` 记录。
- `rebuild_demo_data` 输出新增 `assessment_results`、`answer_history`、`assessment_reports`、`exam_reports` 等摘要字段，便于重建后快速核对演示账号完整性。

## 2026-04-05

### Docs / Config — 文档体系重建与命名统一

- 重写 `docs/README.md` 与根 `README.md` 的文档导航，移除指向不存在文件的旧链接，并补齐当前真实可维护的文档入口。
- 新增 `使用说明.md`、`服务器部署说明.md`、`GraphRAG实现说明.md`、`MEFKT实现说明.md`、`LangChain智能体说明.md`、`大模型接入说明.md`，分别覆盖三端使用、ASGI 部署、GraphRAG、MEFKT、LangChain agent 与 LLM 接入。
- 重写 `docs/安装说明.md`，对齐 Python 3.12、本地 `backend/.env`、`frontend/.env.local`、`vite.config.ts` 代理和当前浏览器巡检命令。
- 统一 `backend/.env.example`、`frontend/.env.example`、`install.py` 与 Swagger 标题中的项目名称表述，并修正 `.env.example` 中的日志键名缩进问题。

### Frontend / Backend — 依赖升级与安全收敛

- 前端直接依赖升级到最新稳定版本：`vite 8.0.3`、`vue-router 5.0.4`、`typescript 6.0.2`、`vue-tsc 3.2.6`、`vue 3.5.32`、`naive-ui 2.44.1`、`@vicons/fluent 0.13.0`、`axios 1.14.0`、`playwright 1.59.1` 等均已落地。
- `frontend/vite.config.ts` 的 `manualChunks` 调整为函数式写法，以适配 Vite 8 / Rolldown 的类型约束；升级后前端 `npm run build` 继续通过。
- 前端新增 `overrides`，将 `lodash` 与 `lodash-es` 强制提升到 `4.18.1`，`npm audit` 已清零为 `0 vulnerabilities`。
- 后端直接依赖 `torch` 升级到 `2.11.0`，并通过 `manage.py check`、`pip check` 与 `ai_services.tests.DKTSyntheticDataRealismTests` 回归验证；其余仍显示过时的 Python 包属于上游显式约束的传递依赖，未做破坏性强升。

### Backend / Tooling — backend/.venv Python 3.12 基线对齐

- `install.py` 现在会显式解析并使用 Python `3.12` 创建 `backend/.venv`，不再直接跟随 PATH 中默认的其他 Python 版本。
- `backend/requirements.txt` 明确记录后端虚拟环境以 Python `3.12` 为基线，并补充说明 `csv` 依赖使用标准库实现，无需额外 `pip install`。
- `README.md` 与 `docs/安装说明.md` 的建虚拟环境命令已同步到 Python `3.12`，避免文档与实际环境版本漂移。

### Frontend / Backend / Tooling — IDE 检查清单收尾与 TypeScript 严格模式启用

- 清理根目录 `index.html` 导出的剩余 IDE 检查项：补齐 `common`、`DKT`、`platform_ai`、`tools`、`exams`、`logs`、`courses` 等后端文件缺失的模块/函数/内部 `Meta` docstring，并在所有条目处理完毕后删除清单文件本体。
- `frontend/tsconfig.json` 启用 `strict` 与 `forceConsistentCasingInFileNames`，移除已弃用的 `baseUrl`，并将 `paths` 映射调整为无需 `baseUrl` 的相对写法。
- 前端 API 与状态层补充了课程选择、测评流程、认证重试等关键链路的显式类型定义，`npm run typecheck` 与 `npm run build` 现已通过，确保严格模式切换后仍可正常构建。

## 2026-04-04

### Frontend / Backend / Tooling — 无点位 GraphRAG 命中优化、删课清理与一键安装

- `student_graph_rag_service.py` 新增问题文本知识点显式匹配与结构关系问题识别；学生端在**未先选知识点**时，会优先走课程级 GraphRAG 证据问答，并自动回填命中的知识点上下文。
- `student.py` 新增 `answer_course_question()`，用于在无焦点知识点时复用课程级 `query_graph + local/global/drift` 混合证据回答问题。
- 删除课程时现在会自动清理课程 GraphRAG JSON 索引、Qdrant 本地集合与 Neo4j `CourseDocument` 投影；新增 `tools.py delete-course --course-id <id> --yes` 受控清理命令。
- 学生端 AI 助手页面统一改为基于实际 `mode` 判断“图谱增强回答”，并完成 Fluent 2 基线下的全局主题、布局壳层与高频组件视觉升级。
- 新增仓库根目录 `install.py` 与 `install.bat`，支持从 0 开始交互式写入敏感配置、安装前后端依赖、迁移数据库、构建前端并生成本地环境文件。

### Backend — Neo4j GraphRAG + Qdrant 混合检索升级

- 新增 `platform_ai/rag/runtime.py`，接入 Neo4j 官方 `neo4j-graphrag-python` 与 Qdrant 本地持久化向量库。
- 新增 `StructuredCourseGraphExtractor`、`TokenHashEmbedder` 与 `SafeSentenceTransformerEmbedder`，实现课程级自定义抽取与可切换向量策略。
- `student_learning_rag` 的 Local Search 现在会优先融合向量命中，再叠加原有社区报告与 DRIFT 图扩展。
- 新增 `FacadeGraphRAGLLM`、官方 `ToolsRetriever` 与 `Text2CypherRetriever` 集成，AI 助手与知识图谱详情现在支持课程内自然语言图查询增强。
- 学生端 `graph-rag/search` 改为优先走 `neo4j_graphrag_qdrant` 混合检索模式，并透出 `supporting_sources`。
- 学生端知识图谱详情接口新增 `graph_rag_summary` 与 `graph_rag_sources`，并可在 `graph_rag_mode = neo4j_graphrag_tools` 时透出图工具增强证据。
- `neo4j_service.py` 新增 `CourseDocument` 图投影同步能力，用于把向量命中文档回接到真实 `KnowledgePoint` 图谱。

### Backend — MEFKT 知识追踪模型接入

- 新增 `MEFKT` 训练与推理链路，支持 `GCN 结构视角 + 属性视角编码 + 线性对齐融合 + 遗忘感知预测` 的工程化实现。
- `kt_service.py` 注册 `mefkt` 可选模型，`/api/ai/kt/model-info` 现可返回论文标题、DOI 与运行时模型元数据。
- 新增 `tools.py train-mefkt` 与 `tools.py mefkt-status`，支持公开数据烟测与业务运行时模型训练。
- 修复 KT 本地模型存在时仍被误判为降级不可用的问题。

### Backend — LLM / KT 配置入口收口

- 删除项目根目录 `.env`，运行配置统一收敛到 `backend/.env`。
- 删除项目根目录 `.venv`，后端运行环境统一收敛到 `backend/.venv`。
- 移除对 `OPENAI_API_KEY`、`LLM_API_KEY`、`KT_SERVICE_URL`、`KT_SERVICE_KEY` 的对外配置支持。
- `LLMService` 与 LangChain agent 默认只解析通义千问 / DeepSeek 提供方配置，并继续通过兼容聊天客户端访问已配置模型。
- 将运行时 `MEFKT` 权重与元数据迁移到 `backend/models/MEFKT/`，与训练工具和推理默认路径保持一致。

### Backend — tools 入口与菜单对齐

- `tools.py` 示例命令改为当前生效的 kebab-case 子命令写法，移除过期示例。
- `tools/cli.py` 交互式菜单补齐 `MEFKT` 训练、GraphRAG 索引、演示数据重建、答辩导入包与浏览器巡检入口。
- `tools/__init__.py` 统一导出 `browser_audit`、`generate_demo_course_archive`、`rebuild_demo_data`、`build_rag_index`、`refresh_rag_corpus` 等新版工具。

### Backend — 演示预置数据时序真实化

- `defense_demo.py` 为 `student` / `student1` 补充练习与阶段测试 `AnswerHistory`，并回填离散的 `answered_at` 时间戳。
- 演示账号现在同时具备 `initial / practice / exam` 多来源轨迹，KT 与推荐链路读取到的是更接近真实学习过程的时序数据。

### Frontend / Demo — 反馈报告与巡检稳定性修复

- `KnowledgeManageView.vue` 修复 `buildRagIndex` 被误写到样式块之后的问题，教师知识图谱页不再出现未定义渲染告警。
- `browser-audit.mjs` 现在会优先选择学生已提交的作业作为反馈报告路由，避免把未提交作业误当作反馈页入口。
- `defense_demo.py` 为预热账号 `student1` 补齐真实阶段测试提交与完成态反馈报告，浏览器巡检可直接验证 `/student/feedback/:examId` 真链路。
- 重新执行三端浏览器巡检后，学生 / 教师 / 管理员报告均无控制台错误和失败请求。

### Backend / Validation — 真实课程联调与图问答模式对齐

- `student_graph_rag_service.py` 透传 `student_learning_rag.answer_graph_question()` 返回的 `mode / query_modes / key_points`，`/api/student/ai/graph-rag/ask` 与 AI 助手接口现在可以正确暴露 `neo4j_graphrag_tools` 与 `graph_tools` 增强模式。
- `ai_services/tests.py` 新增接口级回归测试，覆盖图问答增强模式在 HTTP 响应中的保留行为。
- `platform_ai/rag/runtime.py` 改为为 Qdrant 本地点位生成稳定 UUID，并继续把课程文档真实 `external_id` 写入 payload，修复 `build-rag-index` 时 `Point id kp:* is not a valid UUID` 告警。
- 使用真实课程 `大数据技术与应用`、答辩账号 `teacher / student1 / student` 完成 API 烟测、答辩链路预检与完整浏览器模拟，最新 `output/playwright` 报告与截图已刷新到课程 `72` 的真实联调结果。

### Validation — 论文接入验证

- 执行 `manage.py test ai_services.tests.MEFKTServiceTests ai_services.tests.DKTSyntheticDataRealismTests --verbosity 2`，`5/5` 通过。
- 完成 `assist2009` 公开数据烟测训练，生成 `mefkt_assist2009_smoke.pt`。
- 完成重建后业务运行时模型训练，生成 `backend/models/MEFKT/mefkt_model.pt` 与元数据。
- 使用重建后的课程与账号，验证 `model-info / predict / recommendations / batch-predict` 四条 KT 接口链路均返回 `200`。

## 2026-03-28

### Backend — 初始评测预置数据对齐真实流程

- `defense_demo.py` 评测链路全量重写：新增 `AssessmentQuestion` 中间表关联、`AnswerHistory` 记录（`source=initial`）、贝叶斯掌握率计算、动态评测分数。
- `FeedbackReport.overview` 补全 `score` / `total_score` / `correct_count` / `total_count` / `accuracy` 数值字段，`exam` 显式设为 `None`。
- `question_details` 中 `student_answer` 与 `correct_answer` 使用原始值，与真实提交流程一致。
- `HabitPreference` 补齐全部 11 个调查字段。
- 修复题目内容字符串中中文引号导致的 `SyntaxError`。

### Backend — 演示预置数据真实化

- `defense_demo.py` 全量修订用户可见数据：课程名、班级名、资源标题/URL/描述、章节编号、学生偏好、知识评测描述、学习路径理由、节点标题与建议、作业信息、intro 文本与来源标注均改为真实教学风格内容。
- 资源 URL 从 `example.com` 占位地址改为 `/media/resources/` 本地路径。
- 移除所有"答辩演示"前缀与标识性措辞，仅保留系统标记字段（`defense_demo_preset`）用于后端逻辑识别。

### Frontend — 答辩演示体验优化

- 新增 `useAIProgress` composable（`DEMO_EMBED`），为所有 AI 调用页面提供伪造加载进度条与阶段提示文本。
- `AssessmentReportView` 集成 AI 进度条，轮询间隔从 3s 缩短至 1.5s。
- `LearningPathView` 集成 AI 进度条，新增生成中 2s 间隔自动轮询（最多 60 次）。
- 课程列表 Store 新增 15s 缓存，避免重复加载。
- 评测状态 Store 新增 15s 按课程缓存，避免重复请求。

### Docs — 演示文档同步

- 答辩演示稿更新操作描述，增加 AI 进度条、阶段提示、自动刷新等新功能说明。
- 执行清单新增"前端演示优化说明"章节，记录 `DEMO_EMBED` 标记与清理方式。

## 2026-03-27

### Changed — 2026-03-27

- 新增答辩专用 `teacher / student1 / student` 账号及固定学习链路，支持本地一键重建演示环境。
- 新增 8 分钟答辩演示稿、执行清单与课程导入样例压缩包生成命令。
- 教师端课程管理新增“导入建课”入口，支持新页面打开建课页，并在创建时直接发布到班级。
- 课程详情页题库入口改为课程工作区路由，便于现场直接编辑刚导入课程的题目。
- 新增答辩浏览器场景 `prepare-defense-demo` 与 `simulate-defense-demo`，输出教师/学生链路截图与 JSON 报告。

### Backend — 2026-03-27

- 学习路径新增答辩预置分支：学习节点、知识点介绍、资源推荐、阶段测试反馈与后续节点刷新均可按固定脚本返回。
- 阶段测试接口新增“优先使用节点显式绑定试卷”的策略，便于教师和演示环境稳定控制题目顺序。
- 教师建课接口新增 `publish_class_id` 支持，压缩包导入时会自动过滤上传 ZIP 文件本身并定位资源根目录。
- 历史记录：当时学生知识图谱接口新增 PostgreSQL 回退路径；当前 P7-6 已废止该行为，Neo4j 不可用时必须直接报错。

## 2026-03-23

### Changed — 2026-03-23

- 学生端学习路径页改为仅展示核心统计信息，移除头部说明文案区域。
- 学习路径与首页节点预览改为未完成节点优先展示。
- 学习节点与反馈报告补充知识掌握度变化展示。
- 学生端与教师端主要作业文案统一为“作业”。
- 学习画像页收紧图表与占位高度，减少大面积空白。
- 课程编辑页新增“前往资源导入”入口，便于教师快速进入资源工作区。
- 新增学生端独立 `AI助手` 页面，支持 GraphRAG 图谱检索与图谱增强问答。

### Backend — 2026-03-23

- 知识点新增数据库级简介缓存字段，首次生成后可复用。
- 学习资源推荐统一走课程语料与图谱检索链路，减少静默降级。
- 节点完成、跳过、阶段测试通过后自动刷新学习路径。
- 反馈报告新增掌握度变化明细。
- 学生端 `ai/chat` 在课程上下文下优先走 GraphRAG，新增独立 `graph-rag/search` 与 `graph-rag/ask` 接口。
- Neo4j 知识点前置、后继、路径、详情查询补充课程隔离，减少多课程串图问题。
- 调整调试请求日志输出，成功请求改为紧凑单行格式，错误请求仅保留必要上下文与参数摘要。
- 降低控制台中的 Neo4j、LLM、KT 正常运行日志级别，减少开发环境噪音。
