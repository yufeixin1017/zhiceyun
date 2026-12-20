# AGENTS.md — 智测云工程约束与协作红线

> 本文件用于约束 AI 编程工具与人类开发者在「智测云」仓库中的所有改动，确保 V2 演进过程架构清晰、安全可控、可复现。

## 1. 核心架构红线

1. **Assessment Schema 是单一真相源**：
   - 严禁让大模型直接生成 HTML/JSX。
   - 所有题目（单选、多选、判断、填空、简答）必须先经 Zod `questionSchema` / `quizSchema` 强校验后再进入编辑器、数据库或学生端。
   - 总分必须严格等于 `100`；若简答题包含 `rubric`，各采分点分值之和必须严格等于该题 `score`。
2. **答案与评分标准绝对隔离**：
   - 学生端作答前接口与 SSR 页面必须通过 `toPublicQuiz(quiz)` 显式剥离 `answer`、`explanation`、`rubric`、`criticNote`。
   - 禁止把标准答案、Rubric 或 AI 审校备注泄露到未提交学生的浏览器响应中。
3. **禁止假 AI 降级**：
   - 未配置 `AI_API_KEY` 时，生成、审校、诊断和导师接口必须明确报错，绝不得用预置假题冒充大模型实时输出。
   - 简答题 AI 评阅若遇网络异常，允许标记为 `confidence: "low"` 并提示教师人工复核，不得静默给出满分或编造解析。
4. **多教师权限与数据隔离**：
   - 所有教师端页面和 `/api/quizzes/**` 路由必须校验登录会话并携带 `teacher.id` 查询归属权。
   - 跨教师访问一律返回 `404` / `401`。
5. **时间与安全规范**：
   - 数据库统一以 UTC (`DATETIME(3)`) 存储时间；前端展示和 CSV 导出统一使用 `Asia/Shanghai`。
   - 教师密码使用 `scrypt` 哈希；会话令牌在库中仅存 SHA-256 哈希。
   - 富文本公式/代码渲染（`RichText`）禁止对用户或模型正文使用 `dangerouslySetInnerHTML`，仅允许 KaTeX `renderToString(..., { trust: false, throwOnError: false })`。
   - CSV 导出必须对 `=`, `+`, `-`, `@` 开头单元格进行防公式注入转义。

## 2. 数据库与向后兼容约束

- 所有迁移文件置于 `database/migrations/` 并保持**幂等可重复执行**（使用 `INFORMATION_SCHEMA` + `PREPARE` 判断列是否存在）。
- 不得删除已有字段或破坏已有 `001`–`004` 迁移数据。
- 涉及多表写入（如创建测验+题目、提交答卷+逐题详情、教师复核改分+重算总分）必须包裹在 Drizzle `transaction` 中。
- 保持原有 `POST /api/quizzes/generate`、`pnpm test` 和 `scripts/smoke-test.mjs` 向后兼容。

## 3. Prompt 版本控制与多阶段 Agent 约束

- AI 出题与评阅必须采用模块化分层：
  - `src/lib/ai-generator.ts`：单题/整卷 Schema 归一化、字段兼容与严格校验。
  - `src/lib/ai-agent.ts`：4 阶段可观测流水线（`outline` → 流式 `generate` → `critic` 独立审校 → `validate` 确定性编排）及单题协同。
  - `src/lib/ai-grader.ts`：简答题 Rubric 逐点语义评阅（含分数 Clamp）与苏格拉底错题导师流式对话。
- 所有模型输出必须经过提取 → 归一化 → Zod 校验 → 服务端重算分值四道防线。

## 4. Vibe Coding 验证与提交纪律

- 每个 Milestone 完成后必须执行：
  1. `pnpm test`（全量单元测试）
  2. `pnpm typecheck`（TypeScript 严格类型检查）
- 最终交付前必须执行 `pnpm test:eval` 和 `pnpm build`。
- Git 提交保持原子化与语义化前缀（`feat:` / `fix:` / `chore:` / `docs:` / `test:`），严禁一次性打包提交全部功能，严禁提交 `.env.local` 或任何真实密钥。
