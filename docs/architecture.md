# 智测云 V2：系统架构与核心设计

## 1. 产品边界与教学闭环

智测云 V2 定位为高校课堂的 **AI 智能随堂测评、语义评阅与学情诊断闭环平台**，覆盖完整链路：

```text
多格式课件导入 (PDF/PPTX/DOCX/MD)
  → 4 阶段 SSE 流式 Agent (Outline → Stream Generate → Critic → Validate)
  → 教师人机协同审核 (AI 换题/调难/润色 + Rubric 配平 + 公式预览)
  → 实时课堂投屏大屏 (SSE 动态刷新 + 匿名切换 + 大号二维码)
  → 学生无门槛作答 (LaTeX/代码块 + 简答题 + 答案/Rubric 绝对隔离)
  → 混合评分引擎 (客观题确定性评分 + 简答题 Rubric AI 语义评阅 + 教师人工复核)
  → 个性化反馈 (苏格拉底式 AI 错题导师流式追问)
  → 班级学情诊断 (聚合雷达图 + 3 分钟讲评提纲 + 薄弱点一键生成巩固测验)
```

---

## 2. Assessment Schema 单一真相源

系统严禁大模型直接生成 HTML/JSX，所有题目经 Zod `questionSchema` 与 `quizSchema` 强校验后才进入编辑器、MySQL 与学生端：

- **题型覆盖**：`single_choice`、`multiple_choice`、`true_false`、`fill_blank`、`short_answer`。
- **认知层级**：`bloomLevel`（`remember` / `understand` / `apply` / `analyze`）。
- **结构化 Rubric**：`short_answer` 附带 `rubric: Array<{ point, score }>`，校验规则强制要求 `sum(rubric.score) === question.score`。
- **分值守恒**：全卷由 `allocateScores` 与 `rebalanceRubric`（最大余数法）保证总分严格等于 `100` 且每项采分点均为正整数。
- **可观测追踪**：`quizzes.generation_trace` 保存模型名、耗时、知识图谱要点、Bloom 分布与 Critic 审校修订明细；`quizzes.ai_diagnosis` 保存学情诊断结果。

---

## 3. 多阶段 Agent 编排与意图控制策略

### 3.1 4 阶段可观测出题管线 (`src/lib/ai-agent.ts`)

1. **Stage 1 · `outline`（知识图谱与认知规划）**：先从讲义中提炼 2–5 个核心知识点及布鲁姆目标，解决“每题换一个近义知识点名”和“题型认知层级单一”问题。
2. **Stage 2 · `generate`（流式结构化命题）**：以 `stream: true` 调用大模型，实时解析流式 JSON 字符数与近似已完成题数并通过 SSE 推送前端进度条与预览窗。
3. **Stage 3 · `critic`（独立审校 Agent）**：使用低温 (`temperature: 0.1`) 独立质检 Prompt 检查事实一致性、唯一解、干扰项质量、填空等价表述与 Rubric 可核验性；单题修订稿再次通过 `normalizeSingleQuestion` + Zod 校验，不合法时保留原题并附加审校提示。
4. **Stage 4 · `validate`（确定性编排）**：执行知识点聚类与题型排序（单选 → 多选 → 判断 → 填空 → 简答），重新分配 100 分与 Rubric 采分点。

### 3.2 四道确定性输出防线

```text
模型输出 → JSON 提取 → 字段别名归一化 → Zod 业务规则校验 → 服务端重算分值与 Rubric
```

### 3.3 单题 AI 协同 (`assistQuestionWithAi`)

教师审核草稿时可针对单题触发 `regenerate`（换一题）、`harder`（提高难度）、`easier`（降低难度）、`polish`（质检润色），保持题型、ID 与分值不变。

---

## 4. 混合评阅、人工复核与苏格拉底导师 (`src/lib/ai-grader.ts`)

- **客观题**：纯函数 `gradeObjectiveQuestion`，多选排序去重全对得分，填空 NFKC 规范化支持等价答案。
- **简答题 Rubric 语义评阅**：
  - 并发调用大模型逐点判分，并加入防提示词注入 System 约束；
  - 服务端通过 `clampRubricDetails` 将每点得分强制 Clamp 至 `[0, maxScore]`，重新汇总总分并按 60% 阈值计算达标状态；
  - 置信度分级 `high` / `medium` / `low`；未配置 API 或网络异常时**严格禁止静默满分**，自动记 `0` 分并标记 `confidence: "low"` 等待教师人工复核。
- **教师人工复核（Human-in-the-loop）**：`PATCH /api/quizzes/:id/submissions/:submissionId/review` 在 Drizzle 事务中更新 `answers` 行并重算 `submissions.score` 与 `correct_count`。
- **学生 AI 错题导师**：基于原讲义 + 题目 + 作答 + AI 评语，通过 SSE 流式返回苏格拉底启发式辅导（限制 ≤6 轮对话并做基础限流）。

---

## 5. 安全渲染与答案隔离

- **答案与评分标准隔离**：`toPublicQuiz(quiz)` 显式剥离 `answer`、`explanation`、`rubric`、`criticNote`、`aiDiagnosis`。
- **富文本安全渲染 (`RichText`)**：通过纯函数 `parseRichBlocks` / `parseRichInlines` 拆分为 AST 节点，代码与正文全部走 React 文本节点渲染（零 HTML 注入风险），KaTeX 数学公式渲染强制 `{ trust: false, throwOnError: false }`。
- **权限与数据安全**：教师路由均校验 `scrypt` 登录会话与 `teacherId` 归属；会话令牌仅存 SHA-256 哈希；CSV 导出防公式注入转义。

---

## 6. 实时课堂投屏与学情分析闭环

- **知识点真正聚合 (`src/lib/analytics.ts`)**：对 `knowledgePoint` 进行 NFKC + 小写 + 去空白归一化后合并统计掌握率，修复省赛同名知识点拆行问题。
- **交互式可视化图表 (`src/components/analytics-charts.tsx`)**：纯 React + SVG 实现分数段分布柱状图（含 60 分及格分界）和知识点掌握雷达图（含 60% 薄弱警戒虚线环，知识点少于 3 个时降级为横向条）。
- **SSE 课堂投屏大屏 (`src/app/api/quizzes/[id]/live/route.ts`)**：每 2 秒检查提交指纹，仅在有变化时推送快照（支持全屏投屏与匿名/实名切换）。
- **薄弱点一键补救**：AI 诊断报告持久化至 `quizzes.ai_diagnosis`，点击「针对薄弱点生成巩固测验」通过 `/teacher/create?remedialFrom=<quizId>` 自动带入薄弱知识点与典型误区，形成闭环。

---

## 7. 数据库演进与一键复现

- 所有迁移（`001`–`005`）置于 `database/migrations/`，全部幂等可重复执行。
- `scripts/bootstrap-db.mjs` 在容器或本地启动时自动等待 MySQL 就绪、执行缺失迁移，并在 `AUTO_SEED_DEMO=true` 且为空库时注入演示教师与 3 门 V2 演示课程测验。
- `scripts/eval-ai.mjs` 提供确定性离线评测（`pnpm test:eval`）与可选真实模型端到端基准测试（`node scripts/eval-ai.mjs --live`）。
