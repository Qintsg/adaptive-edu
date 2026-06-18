# AGENT_TODO — 全栈优化执行清单

> 任务卡详情、横切规范（Element→Naive 对照表、双主题 token、TS 迁移范式）、验证矩阵均在根目录 `全栈优化方案.md`，**开工前先读对应任务卡与第 0 节执行总则**。
> 领卡规则：开工时把状态改为 `[~] 进行中 @日期`；完成改 `[x]` 并在行尾补 `→ commit 哈希 + 一句话结果/剩余风险`；同一页面不允许两张进行中的卡同时改。
> 状态以本文件为准，内容以方案文件为准；执行中发现方案与代码现实冲突，以代码为准并回写修订方案对应卡。

## P0 质量工程基线（先立验证手段）

- [x] P0-1 接入 ESLint 9（flat config）+ 机械修复清零 → afd88c3 / ee8217f + ESLint 9 flat config、lint/lint:fix 脚本，lint/typecheck/build 通过
- [x] P0-2 接入 Vitest + 首批纯逻辑单测（errors/authTokens/course store/markdown/courseCover） → b67c5e5 + Vitest/happy-dom 基建，5 个 spec/29 断言通过
- [x] P0-3 构建产物体积基线（visualizer，数字回填方案 16.4 节） → afd88c3 / 80d5a25 / ee8217f + ANALYZE=1 stats.html 忽略，基线已回填 16.4
- [x] P0-4 浏览器巡检扩展（--theme/--viewport 参数、console.error 断言） → a364a5a + 参数透传、截图分目录、console.error/pageerror 阻断

## P1 Fluent 2 完整主题系统（页面改造前的基座）

- [x] P1-1 token 体系扩展：palette/semantic 双主题源 + buildNaiveThemeOverrides（依赖 P0） → b93f7ee / ee8217f / 3449b6b / 55ed788 / b4cb759 + 双主题 token/Naive overrides/CSS vars 工厂，review 补齐 Fluent 兼容变量别名，补齐 theme token/ECharts/contrast 单测并通过 `npm run test -- theme`
- [x] P1-2 主题 store（light/dark/system + 持久化）+ n-config-provider 接线 + n-global-style → 774f510 + 主题 store/Naive darkTheme/CSS vars 接线，theme store 单测通过
- [x] P1-3 styles/index.css 全局 !important 覆盖拆解归位（高风险，独立 commit） → cfe4874 + Naive overrides 承接组件样式，index.css 清除全局 .n-* !important 覆盖，lint/theme tests 通过
- [x] P1-4 主题切换入口（用户菜单/侧栏）+ 壳层与认证页暗色适配 → 339f73f / 24ae981 + 认证页三段式主题控件、用户菜单主题子菜单与主题图标接入，lint/theme tests 通过
- [x] P1-5 ECharts 双主题（useEChart 收口）+ D3 变量化 + markdown 暗色 → 2674a27 / e63c8e4 + Fluent ECharts 主题工具、图谱 CSS 变量化与 Markdown 暗色样式，lint/定向测试通过

## P2 技术债清偿（依赖 P1-1/P1-2；P2-7 必须最后）

- [x] P2-1 原生 Naive UI 范式 + 试点页（NotFound、ActivationCode）+ useServerTable → 4c2b5f9 / 30a0b69 + useServerTable 分页/竞态/错误状态单测已提交；ActivationCode 原生 n-data-table/n-modal/n-form 与 404 主题变量化已随页面块提交
- [x] P2-2 管理端批次（6 页，UserManageView 同步拆分） → 30a0b69 / a1e5191 / 4d59ebf + 管理端用户/课程/班级/日志/设置/仪表盘原生 Naive 化，日志/统计 API 类型化，lint/test/typecheck/build 与未登录路由 smoke 通过
- [x] P2-3 认证与通用批次（登录/注册/403/404 + 壳层组件） → e59aeb4 / review-fix ddbd6bb + 登录/注册/403/404 页面 TS 化，Naive FormRules 校验、通用错误文案映射、主题变量和 user store 会话类型收口；review 补齐后端“此激活码不能用于teacher注册”错误的人话映射；`npm run test -- auth`、定向 eslint、`npm run typecheck`、`npm run build` 通过，剩余风险为未在当前轮跑真实浏览器表单 smoke，build 仍有既有 naive-ui 大 chunk 警告
- [x] P2-4 教师端批次（12 页，两个 497/496 行详情页同步拆分） → 7e43add + 教师端页面原生 Naive 化，课程详情拆到 `course-detail/` 子组件并删除旧 CSS，题库旧 JS 文件删除；`npm run test -- teacher course question`、定向 eslint、typecheck/build 通过
- [x] P2-5 学生端批次 A（基础 10 页，3 个超 450 行页面同步拆分） → b5ab0c5 + 学生基础页原生 Naive 化，设置页抽出 `useSettingsView`，班级/资源/设置页完成原生交互；定向 eslint、`npm run typecheck` 通过，`ResourceListView.vue` 仍 527 行，下次改动继续拆
- [x] P2-6 学生端批次 B（测评/图谱/路径/任务/AI/Agent/考试 复杂页） → eb206a6 + 学生复杂页旧适配层语义清零，测评页补答题卡/提交确认/草稿恢复组件和报告模型单测；`npm run test -- assessment`、学生端测试、lint/typecheck/build 通过
- [x] P2-7 删除 naive-element-adapter.js 与图标全量注册 → ce98a3d + 删除适配层/兼容图标文件与 main.ts 注册，源码无兼容层残留引用，typecheck/build 通过；已打 tag `opt/p2-7-adapter-removed`，build 仍有既有 naive-ui/echarts 大 chunk 警告
- [x] P2-8 学生端 JS→TS（useStudentAIStream 等 6 文件，含状态机单测） → 05e6b93 / 50ae20a / 55f790c / 5d473d6 + useStudentAIStream、路径、任务学习、画像/反馈模型与 composable 已 TS 化并补状态机单测，结构化 NEO4J_UNAVAILABLE 跳过 HTTP fallback；lint/test/typecheck 通过
- [x] P2-9 教师端 JS→TS（实际 7 文件）+ 收紧 ESLint js 宽松规则 → 7e43add + 教师端资源/题库/知识图谱/作业 composable 与模型 TS 化，本轮删除 `questionListModels.js` / `useTeacherQuestionList.js` 残留，frontend/src 业务 JS 清零，lint/test/typecheck/build 通过

## P3 全局壳层与认证体验（依赖 P1）

- [x] P3-1 路由进度条接线 + scrollBehavior + guards 类型化 → ebc284c + 路由 loading bar/scrollBehavior/guards 类型化与路由错误测试已提交，guards 定向测试/lint/typecheck 通过
- [x] P3-2 DefaultLayout 响应式（折叠侧栏/移动端抽屉/面包屑/useBreakpoint） → 9a227cb / bbe0a08 + useBreakpoint 基础能力与单测、n-layout-sider/移动抽屉/两级面包屑页面接入已提交；lint/typecheck/build 通过，390px Playwright smoke 因本机浏览器二进制缺失未执行
- [x] P3-3 SectionCard 状态化（loading/empty/error）+ 空态文案规范 + 3 示范页 → dcf6aec / b5ab0c5 / 2a23374 / a1e5191 + SectionCard loading/empty/error 状态能力与单测已提交；学生资源、教师题库、admin 日志示范接入已随对应页面块提交，52 tests/typecheck/lint/build 通过
- [x] P3-4 登录注册重做（分步注册/键盘可达/错误人话化，依赖 P2-3） → e59aeb4 / review-fix ddbd6bb + 登录页支持仅记住账号、登录失败保留账号并清密码、注册页三步式账号/身份/确认流程、教师激活码内联说明和认证错误人话化；review 补齐激活码角色不匹配错误映射；`npm run test -- auth`、定向 eslint、`npm run typecheck`、`npm run build` 通过，剩余风险为未在当前轮做纯键盘真实浏览器注册→登录回归
- [x] P3-5 全局错误与网络状态（message 去重/离线 banner/chunk 失效引导刷新） → 9a227cb / 43e12f4 / ebc284c / bbe0a08 + useNetworkStatus 基础能力、feedback message 2s 去重、错误操作通知、chunk 失效刷新提示、离线 banner 与恢复提示已提交；lint/typecheck/build 通过，离线浏览器 smoke 因本机 Playwright 浏览器二进制缺失未执行
- [x] P3-6 无障碍与渲染安全（markdown sanitize 审计、focus-visible、对比度、reduced-motion） → 079779a / db53afc + markdown sanitize 出口已落地并通过定向测试；全局 focus-visible 与 prefers-reduced-motion 样式已补齐，lint/typecheck 通过

## P4 学生端（依赖 P2-5/P2-6、P3-3；P4-7/4-8 流式部分依赖 P7-1）

- [x] P4-1 Dashboard 行动导向重构（继续学习/待办/掌握度速览，评估聚合接口） → cfc96e9 + 学生 Dashboard 改为聚合接口首屏、行动卡组件拆分，聚合接口返回继续学习/待办/薄弱点/活动/反馈/Agent 入口并兼容旧字段；后端 Dashboard 测试、前端 dashboardModels 定向测试和 typecheck 通过；剩余风险为真实登录浏览器端 390px/student-flow-smoke 需后续统一复测
- [x] P4-2 课程选择页（搜索筛选/统计字段/切课 store 失效链路） → cfc96e9 / review-fix 86ddd81 + 课程列表统计字段/current_class_id/同课多班 class_id 切课修复、选课页搜索防抖/学期筛选/继续上次课程/统计卡片/redirect 跳转、courseContextKey 驱动 Dashboard 刷新并清测评缓存；review 修复 `switchCourse(courseId, classId)` 在同一课程多班级时误选第一条课程的问题；后端课程测试、前端 courseSelectModels/course store/assessment 定向测试和 typecheck 通过；剩余风险为真实浏览器端切课联动、student-flow-smoke 与 OpenAPI bundle 后续统一复测
- [x] P4-3 测评防丢失（useAnswerDraft/useLeaveConfirm）+ 报告增强 → 9b90779 / eb206a6 + useAnswerDraft/useLeaveConfirm 基础能力与单测已提交；三类测评接入草稿恢复/离开确认/答题卡/提交确认，习惯页改 n-steps，报告页补雷达/掌握度表/薄弱点跳转和模型测试；`npm run test -- assessment`、学生端测试、typecheck/lint/build、后端 check/makemigrations dry-run 与 390px Playwright smoke 通过
- [x] P4-4 知识图谱深化（双实现裁决/KT 掌握度着色/搜索过滤/详情动作/千点性能） → d24e7b3 / review-fix 3c2c02c + 学生图谱保留 ECharts 单实现，补搜索联想、章节/掌握度过滤、缩放/适配视图、掌握度图例、KT 掌握度叠加与不可用提示、详情抽屉练习依据/资源/题目数/最近练习/GraphRAG 二段加载；旧 JS 模型与 composable 已 TS 化并删除，图谱模型单测覆盖大图 progressive/circular 模式；review 修复知识图谱/知识点详情/GraphRAG 证据失败时通用 toast 覆盖后端结构化错误的问题，确保 Neo4j/GraphRAG 不可用文案直显且不重复提示；`npm run test -- knowledge`、定向 eslint、`npm run typecheck`、`npm run build` 通过，剩余风险为未在当前轮做真实千点 FPS 浏览器抽查，build 仍有既有 naive-ui 大 chunk 警告
- [x] P4-5 学习路径页（时间线视图/四态节点/流式生成进度/Agent 绑定建议）@2026-06-14 → 50ae20a + 学习路径页改为阶段时间线和详情侧栏，旧 JS 模型/composable TS 化并补模型与状态机单测；刷新路径显示阶段进度、已完成节点保留提示，支持 profile/knowledge_map point_id 聚焦，接入学习包 Agent 绑定建议的接受/忽略/恢复；review 修复顶部继续入口绕过 pending/locked 状态和当前阶段测试误跳报告模式的问题；`npm run test -- learningPath`、定向 eslint、`npm run typecheck`、`npm run build` 通过，剩余风险为未做真实浏览器端路径刷新和 Agent 绑定建议 smoke，build 仍有既有 naive-ui 大 chunk 警告
- [x] P4-6 任务学习页拆分（~1900 行体系 → task-learning/ 子目录）+ AI 介绍不阻塞首屏 → 55f790c + 主页面拆出知识点介绍卡和阶段测试卡，旧 JS 模型/composable TS 化并补 taskLearning 模型与状态机单测；AI 介绍移到资源/测试主体之后，不阻塞首屏资源和阶段测试；review 修复缺少 nodeId 时 loading 卡死、无必修资源无法继续、完成学习缺少必修资源防线的问题；`npm run test -- taskLearning`、定向 eslint、`npm run typecheck`、`npm run build` 通过，剩余风险为未做真实浏览器端资源打开/阶段测试提交 smoke，build 仍有既有 naive-ui 大 chunk 警告
- [x] P4-7 AI 助手（会话持久化/停止生成/虚拟滚动/来源 chips/降级标识）→ 05e6b93 / fd2ee72 / review-fix 983fd96 + 流式状态机、停止生成、结构化错误处理和会话类型模型已提交；AI 助手页面补会话 localStorage 持久化、历史抽屉、新对话、停止生成、失败重试、长会话分页、回到底部浮标、快捷提问、来源 chips、图谱跳转、安全链接、markdown sanitize 与代码复制；Neo4j/GraphRAG 结构化错误直显为失败消息，不进入普通降级 badge；review 修复用户消息误显示“待定”模式、无 sources 时空来源面板，以及 GraphRAG HTTP 成功结果缺省 mode 被误标为 `llm_fallback` 的问题，现缺省为 `graph_rag` 并透传 `ai_meta`；`npm run test -- ai-assistant`、定向 eslint、`npm run typecheck`、`npm run lint`、`npm run build` 通过，剩余风险为未做真实浏览器端断 WS 和 localStorage 长会话容量 smoke，build 仍有既有 naive-ui/echarts 大 chunk 警告
- [x] P4-8 Agent 学习页（实时进度时间线/质量报告可视化/证据跳转/效果闭环）→ c69baad + 主文件拆分至 184 行，画像缺失字段追问、质量报告、证据跳转与效果摘要闭环已接入；本次补齐 EvidenceDrawer 证据来源模型、知识点/资源库跳转、无证据警示和 GeneratedResourceCard 可访问按钮/主题色；review 覆盖无 ID 证据跳转与资源页 query 筛选；`npm run test -- agent`、定向 eslint、`npm run typecheck`、`npm run build` 通过，P7-1 WS 未接入时保留 HTTP 回放降级；剩余风险为未做真实浏览器端全闭环 smoke，build 仍有既有 naive-ui 大 chunk 警告
- [x] P4-9 考试防丢失（草稿双保险/倒计时/答题卡/自动交卷） → 10955ae / e9a2559 / review-fix c6b222a + 后端显式区分 `ExamSubmission.status/draft_saved_at`、草稿/正式提交行锁隔离、作答门禁和反馈/统计过滤回归已提交；前端作业列表按进行中/未开始/已截止/已完成分组，作答页接入本机与云端草稿双保险、恢复提示、吸顶倒计时、5 分钟提醒、到时自动交卷、答题卡导航、待查标记和提交前未答题清单；review 修复云端草稿并发同步慢请求覆盖新答案的竞态，并让倒计时到 0 的同一 tick 立即自动交卷；`exams.tests.test_exams`、`npm run test -- exam`、定向 eslint、`npm run typecheck`、`npm run build` 通过，剩余风险为未在当前轮连接真实浏览器复测倒计时耗尽场景，build 仍有既有 naive-ui 大 chunk 警告
- [x] P4-10 画像与反馈报告页（异步刷新/依据标注/历史列表/打印样式）@2026-06-15 → 2b4d6f9 / 5d473d6 + 画像证据元信息收紧为测评维度计数，反馈报告页补历史侧栏、建议动作、Markdown 安全出口和打印样式，学习路径可按 point_id/focus_point_id 聚焦；review 修复画像页可见英文残留，并在前端归一化层过滤非 completed 历史报告，避免生成中报告进入左侧历史；`npm run test -- profile feedback`、定向 eslint、`npm run typecheck`、`npm run build` 通过，剩余风险为未做真实浏览器端打印预览和画像刷新 smoke，build 仍有既有 naive-ui/echarts 大 chunk 警告

## P5 教师端（依赖 P2-4、P3-3）

- [x] P5-1 教学中心 Dashboard（待办/风险学生/可下钻统计）→ 7e43add + 教学中心改为课程概览/待办/风险学生/最近班级四块式工作台，复用 `useTeacherCourseContext`；`npm run test -- teacher course question`、定向 eslint、`npm run typecheck`、`npm run build` 通过，剩余风险为大 chunk 警告与后续真实浏览器 smoke
- [x] P5-2 课程工作区导航一致性（四区 tabs/上下文 composable）→ 7e43add + 新增统一课程工作区 tabs 与路径模型，课程概览、题库、资源、知识图谱、作业页接入同一导航和上下文；review 顺手清理教师页英文 eyebrow；`npm run test -- teacher course question`、定向 eslint、`npm run typecheck`、`npm run build` 通过
- [x] P5-3 知识图谱管理（表格+图双视图/关系编辑/批量导入/删除影响提示） @2026-06-15 → 6b3c054 + 表格/图谱双视图、关系 PUT 原子编辑、导入预览确认、删除影响与课程权限校验已完成；剩余风险为未做真实浏览器文件导入端到端，build 仍有既有大 chunk 警告
- [x] P5-4 题库管理（useServerTable/题型化编辑器/QuestionRenderer 两端共用/批量导入） @2026-06-16 → 2a23374 + 服务端分页筛选、题型化编辑、共用题目渲染与预览确认导入闭环完成；剩余风险为未做真实浏览器文件上传端到端，build 仍有既有大 chunk 警告
- [x] P5-5 资源管理（上传队列进度/RAG 索引状态徽标，依赖 P7-5） @2026-06-16 → 5567d31 / review-fix 2686231 + 多文件上传队列、逐资源 RAG 徽标、课程级索引状态/重建和资源接口课程权限校验已完成，review 阻塞项已补齐；剩余风险为未做真实浏览器多文件上传端到端、课程级 RAG 刷新去抖留给 P7/P8，build 仍有既有大 chunk 警告
- [x] P5-6 作业管理（组卷向导/批改工作台/成绩分析图表） @2026-06-16 → 83332ad + 四步组卷向导、教师人工批改接口/工作台、成绩分析面板与 OpenAPI/文档已完成；剩余风险为未做真实浏览器端建卷→学生作答→批改→分析全链路，build 仍有既有大 chunk 警告
- [x] P5-7 班级与学生画像（风险列/课程上下文切换/组件与学生端复用/CSV 导出） @2026-06-17 → ce66e9c / review-fix 8c084a2 + 班级详情升级为按课程上下文切换的学生画像横向视图，补平均掌握度/班级均值/薄弱项/正确率/最近活跃/风险列与安全 CSV 导出；教师画像详情复用学生端画像模型和 `components/profile` 能力雷达/掌握度卡片；review 修复后端显式 `weekly_active=0` 被前端误回退的问题，并把统计卡文案收敛为班级掌握均值；剩余风险为未跑真实浏览器端 CSV 下载和多课程班级切换 smoke

## P6 管理端（依赖 P2-2）

- [x] P6-1 五个列表页 useServerTable 范式统一 @2026-06-17 → 30a0b69 + 管理端用户/课程/班级/激活码列表统一 `useServerTable`、`ToolbarRow`、批量选择栏和主操作+更多菜单范式；用户/激活码接真实后端批量删除与当前筛选导出，课程/班级仅导出当前页所选 CSV；前后端 CSV 公式注入防护、翻页/改 pageSize 清空选择和用户管理页首屏加载回归已覆盖；日志页范式收口留在 P6-3 提交
- [x] P6-2 用户与激活码治理操作流（批量/重置密码/生成导出） @2026-06-17 → 30a0b69 / review-fix 1197ebb + 用户管理新增批量启停接口/前端批量操作、严格布尔状态解析、当前管理员排除保护、重置密码一次性临时密码展示与关闭清理、角色变更确认；review 修复当前管理员编辑自身资料时前端带原角色导致后端误判“修改自己角色”的问题，并补同角色放行/真实角色变化拒绝回归；激活码管理补状态筛选、使用人回链、生成结果复制/本次 CSV 导出、后端 `is_used` 状态归一化和结果关闭清理；日志描述补单条/批量用户治理动作，审计提示收敛为“系统将记录”；剩余风险为未跑真实浏览器端复制/CSV 下载 smoke，`ActivationCodeView.vue` 下次改动优先继续拆分，批量启停采用 queryset.update 不触发模型 save 副作用需后续状态副作用设计时复核
- [x] P6-3 系统日志可观测性（着色/筛选/详情抽屉/自动刷新） @2026-06-17 → a1e5191 / f214766 + 系统日志页补齐 INFO/WARNING/ERROR 级别着色、模块/操作/用户/关键词/快捷时间组合筛选、行点击详情抽屉、失败日志错误上下文复制和默认关闭的 30s 自动刷新；后端日志列表补齐 `action` 旧参数到 `action_type` 的真实兼容；OpenAPI/README/使用说明/CHANGELOG 已同步，补提交类型化日志 API；`npm run test -- log`、`npm run typecheck`、后端日志定向测试、check/makemigrations dry-run、Redocly lint/bundle 通过，剩余风险为未跑真实浏览器端复制和自动刷新 smoke，build 仍有既有大 chunk 警告
- [x] P6-4 控制台健康面板（依赖 P7-5；Neo4j 未配置/不可用显示 error 并阻断图谱能力） @2026-06-17 → 4d59ebf + 管理端控制台接入 `/api/admin/system/health`，新增 PostgreSQL/Neo4j/RAG/KT/LLM 健康卡组和手动刷新；Neo4j 未配置/不可用显示 `error`，文案明确知识图谱与 GraphRAG 图增强能力已阻断，不提示事务库替代；RAG 仅展示后端真实课程索引计数；OpenAPI/README/使用说明/CHANGELOG 已同步；前端健康模型单测、`npm run lint/test/typecheck/build`、后端健康定向测试、check/makemigrations dry-run、Redocly lint/bundle 通过，剩余风险为未连真实 Neo4j/Qdrant 做浏览器健康卡 smoke，build 仍有既有大 chunk 警告

## P7 智能链路全栈优化（后端为主，可与 P2~P6 并行）

- [x] P7-1 统一 AI 任务 WS 通道（learning_package/path_planning/profile_analysis/feedback_report 四类 + useAIStreamTask + HTTP 降级保底） @2026-06-17 → 127e9a6 + 新增 `ws/ai/task/` 长任务协议并接入 A3 学习包实时轨迹，结构化 `NEO4J_UNAVAILABLE` 不触发 HTTP fallback；剩余风险为未做真实代理/浏览器 WS smoke
- [x] P7-2 AI 任务持久化与可恢复（AgentRun 泛化 vs AITask 新建先评估/跨页通知） @2026-06-17 → 80d5a25 + 新增 AITask envelope、WS/HTTP 统一持久化任务记录、A3 学习包最近任务恢复；review 修复 start 后断线重复 HTTP 执行与业务 DTO 混入 task metadata；剩余风险为未做真实浏览器 WS 断线恢复 smoke、未实现后台续跑/跨页完成通知
- [x] P7-3 降级透明化标准（ai_meta 字段 + AIMetaBadge + 拔 Key 全链路验证） @2026-06-17 → 983fd96 + `ai_meta` 已接入学生 AI 主链路、WebSocket done、A3 学习包、持久化任务结果和 HTTP fallback；前端新增 `AIMetaBadge`、任务 HTTP fallback 标识，并补 AI 助手 GraphRAG HTTP 成功结果透传 `ai_meta`；Neo4j 强依赖错误仍直显不进入降级 badge；后端流式定向测试、前端 ai_meta/流式/任务定向测试、`npm run lint/typecheck/build`、后端 check/makemigrations/compileall 通过，剩余风险为未在真实浏览器中拔掉 LLM_API_KEY 做端到端视觉 smoke，build 仍有既有大 chunk 警告
- [x] P7-4 N+1 审计与缓存（五个重点接口/图谱结构缓存/KT 批量策略） @2026-06-18 → f69710f / 0ba680a / 02ba702 / d563708 + 图谱结构缓存、KT batch 上限与短缓存已落地；`profile_p7_4_queries.py --repeat 2` 固化同进程缓存命中审计，复测确认图谱结构第二轮约 20ms、KT batch 第二轮仅剩操作日志 1 条 SQL，教师班级学生画像为固定批量查询未发现按学生数增长的 N+1；review 修复 KT cache key 未区分空目标列表与缺省目标列表的误命中风险；剩余风险为未连真实大班级/真实 Neo4j-Qdrant 全链路做压测
- [x] P7-5 RAG 索引状态与系统健康接口（服务 P5-5/P6-4，复用 tools 检查函数） @2026-06-16 → 5c0ee49 + 教师课程 RAG 状态/后台重建与管理端系统健康接口已完成；剩余风险为未触发真实大课程 GraphRAG 后台重建耗时链路
- [x] P7-6 Neo4j 强依赖与禁止事务库图谱替代契约 @2026-06-17 → 127e9a6 / 365144f / 3528051 / 60cf47e + Neo4j 未配置/不可用/查询失败、GraphRAG 向量集合/图投影缺失、ToolsRetriever 未返回 Text2Cypher 图证据时统一 503 或结构化 WS error，学生/教师图谱与 GraphRAG 禁止事务库/纯向量/纯语义/通用 LLM 替代；教师题库/资源/图谱写后刷新 GraphRAG 任意失败会回滚 PostgreSQL，课程创建导入归档和课程删除前外部图谱资产清理失败也会返回 503 并保留事务库课程；本次追加审计清理课程级 GraphRAG `llm_fallback` 命名残留，补 Neo4j 不可用时 runtime 不继续检查 Qdrant/本地向量集合的回归测试，并记录 Text2Cypher 内部 Cypher 保底仍必须执行 Neo4j；2026-06-18 再补 settings 显式配置契约、LangChain Agent GraphRAG 工具强依赖和种子课程同步强依赖：运行时不提供 localhost/password 隐式默认值，未配置或部分配置直接视为不可用，agent 工具异常/包装异常/空证据、缓存/事务库/向量/语义/课程元数据/LLM 均不得回退，`seed_database_from_testdata` 同步课程图谱时 Neo4j 不可用直接失败；删除链路跨 Neo4j/Qdrant/本地索引非单事务，若部分外部清理已执行后失败需重试删除或重建课程 GraphRAG 产物；OpenAPI/README/使用说明/A3/CHANGELOG 已同步，后端定向测试、前端流式单测、check、makemigrations dry-run、Redocly lint/bundle 通过；剩余风险为未连真实 Neo4j/Qdrant 实例跑全链路 smoke

## P8 性能与构建（依赖 P2-7）

- [x] P8-1 manualChunks 分包 + 依赖审计 + 体积对比落数 @2026-06-18 → 64a84b9 + `manualChunks` 补 `vendor` 兜底，依赖审计确认 `d3` 已不在前端直接依赖中、`lodash/lodash-es` 均来自 Naive UI；`npm run build` 通过，新增 vendor 26.27 KiB gzip，user chunk 降至 10.56 KiB gzip，首屏目标仍被 naive-ui/echarts 大 chunk 阻塞，后续交给 P8-2/P8-3
- [x] P8-2 ECharts 按需注册（echarts/core，ESLint 固化禁全量导入） @2026-06-18 → ee8217f + `useEChart` 切到 `echarts/core` 并按需注册 Bar/Graph/Radar 与组件/CanvasRenderer，ESLint 禁止 ECharts 包根入口导入；`npm run lint/test/typecheck/build` 通过，echarts chunk 降至 200.26 KiB gzip；剩余风险为未做真实浏览器亮暗主题图表 smoke，build 仍有 naive-ui 大 chunk 警告
- [x] P8-3 D3 处置（按 P4-4 裁决删除或子包化） @2026-06-18 → afd88c3 + 删除旧 `useKnowledgeGraphD3.js`，前端直接依赖与锁文件移除 `d3`，源码审计和 `npm ls d3 --depth=4` 确认无 D3；同步前端 lint/test/visualizer 元数据，`npm run lint/test/typecheck/build` 通过；剩余风险为未做真实千点 FPS 浏览器抽查，build 仍有 naive-ui 大 chunk 警告
- [x] P8-4 感知性能（角色首页 prefetch/图片 lazy/CPU 节流口径抽查） @2026-06-18 → b3ce0c8 + 三端 Dashboard 首次加载成功后按角色 idle 预热高频路由 chunk，补 hash 静态资产强缓存文档与 prefetch 单测；图片审计确认业务课程封面为固定高度 CSS 背景、当前无需 lazy `<img>` 改造；`npm run test -- prefetch`、`npm run typecheck`、`npm run build` 通过；剩余风险为未做真实登录浏览器 CPU 4x 节流交互计时，build 仍有 naive-ui 大 chunk 警告

## 执行备忘

- 每卡必跑验证见方案第 0.2 节表；OpenAPI 改动必须 lint+bundle；每卡完成同步 `docs/CHANGELOG.md`。
- 高风险卡完成后打 tag：P1-3、P2-7、P7-1。
- API 缺口先查方案 16.3 表再新增，防止重复造接口。
- P2 完成后 review 已执行：修复 Markdown `v-html` XSS 高危项并补 2 个 sanitizer 单测；教师端题库/资源导入补客户端扩展名校验；架构 watch 项（课程选择契约、DTO 复用、全局 page chrome）随 P3-P5 后续收口。
- P3 完成后 review 已执行：本轮复查路由名、壳层依赖、feedback/SectionCard/useServerTable/useBreakpoint/useNetworkStatus 单测，未发现阻塞 P4 的回归；剩余 watch 项为 P4 学生端页面深度交互、更全面键盘走查，以及本机 Playwright 浏览器二进制缺失导致的 390px/离线 smoke 补跑。
- P8 完成后 review 已执行：代码/锁文件确认无 D3 直接依赖，ECharts 包根入口有 ESLint 约束，P8-4 预热单测覆盖成功/失败路径；review 修复 README 与 A3 开源合规说明中 D3 依赖残留口径。剩余 watch 项为 `naive-ui` 大 chunk、真实浏览器 CPU 4x Dashboard 计时和千点图谱 FPS 实机验收。
