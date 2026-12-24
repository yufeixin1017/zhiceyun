# 智测云 V2

> 面向高校课堂的多阶段 Agent 随堂测评、语义评阅与学情诊断闭环平台

智测云 V2 将高校课堂随堂测验从“单次调用大模型出客观题”升级为完整的 **「教 → 测 → 评 → 诊 → 补」** 教学闭环：教师拖拽上传 **PDF / PPT / PPTX / DOCX / Markdown** 课件，**4 阶段 SSE 流式 Agent** 可视化完成知识图谱规划、结构化出题与独立 Critic 审校；支持 **LaTeX 数学公式、代码块、简答题 Rubric 语义评阅与教师复核改分**；配备 **深色高对比实时课堂投屏大屏**、**交互式分数段/雷达图**、**AI 班级诊断与 3 分钟讲评提纲**、**薄弱点一键生成巩固测验**，以及学生端 **苏格拉底式 AI 错题导师**。

项目仓库：**https://github.com/yufeixin1017/zhiceyun**

## 公网演示与测试账号

- 演示地址：https://luis-gratuit-validation-iii.trycloudflare.com
- 教师手机号：`16666666666`
- 密码：`qwer@1234`

> 学生打开测验链接或扫描二维码后无需注册即可作答。

---

## 一、1 分钟一键复现（Docker Compose 推荐路径）

评委无需手动安装 MySQL、建账号或逐条执行 SQL 迁移。执行下面两条命令即可启动包含**自动数据库迁移（`001`–`005`）+ 评审演示数据**的完整系统：

```bash
cp .env.docker.example .env
# 可选：在 .env 中填入真实 AI_API_KEY（DeepSeek 或任意 OpenAI 兼容接口）
docker compose up -d --build
```

启动完成后自动就绪：

- 产品首页：http://localhost:3000
- 教师登录：http://localhost:3000/login（默认自动初始化演示账号 `16666666666` / `qwer@1234` 及示例课程测验；线上公网演示环境另已基于真实课件完整生成 4 门专业课测验、24 份虚拟作答与 AI 诊断）
- 数据库健康检查：http://localhost:3000/api/health

> 幂等保证：自动 Seed 仅在演示账号名下无任何测验时执行，绝不会覆盖已有数据；如需关闭自动 Seed，在 `.env` 设置 `AUTO_SEED_DEMO=false`。

---

## 二、10 分钟手动复现指南（本地 Node + MySQL）

### 1. 环境要求

| 软件 | 推荐版本 | 用途 |
|---|---|---|
| Node.js | 22.x（最低 20.9） | Next.js 与脚本运行环境 |
| pnpm | 11.x | 依赖安装 |
| MySQL | 8.x | 持久化教师、测验、题目、提交、Rubric 评阅与 AI 诊断 |
| OpenAI 兼容 API | DeepSeek 等 | 启用实时 AI 出题、审校、语义评阅、诊断与导师对话 |

### 2. 安装依赖与配置环境变量

```bash
git clone https://github.com/yufeixin1017/zhiceyun.git
cd zhiceyun
pnpm install --frozen-lockfile
cp .env.example .env.local
```

编辑 `.env.local`：

```dotenv
AI_API_KEY=你的真实模型密钥
AI_BASE_URL=https://api.deepseek.com
AI_MODEL=deepseek-chat
DATABASE_URL=mysql://zhiceyun:你的数据库密码@127.0.0.1:3306/zhiceyun
COOKIE_SECURE=false
# PUBLIC_BASE_URL=https://你的公网域名或隧道地址
```

### 3. 一键幂等迁移与可选演示数据

```bash
# 仅执行尚未应用的 SQL 迁移（001~005）
pnpm db:bootstrap

# 或同时为演示账号注入 3 门 V2 课程测验（不覆盖已有数据）
AUTO_SEED_DEMO=true pnpm db:bootstrap
```

### 4. 测试、评测、构建与启动

```bash
pnpm test        # 57 项全量单元测试
pnpm test:eval   # 19 项离线确定性 AI 评测报告（加 --live 可跑真实 DeepSeek 端到端基准）
pnpm typecheck   # TypeScript 严格类型检查
pnpm build       # Next.js standalone 生产构建
pnpm start       # 启动服务
```

---

## 三、V2 核心升级亮点（国赛版）

| 模块 | 核心能力 | 对应文件 |
|---|---|---|
| **多格式课件导入** | 拖拽上传 PDF / PPT / PPTX / DOCX / MD / TXT，自动抽取章节与页码文本 | `src/lib/file-extractor.ts`、`src/app/api/quizzes/extract-file/route.ts` |
| **4 阶段 SSE Agent** | `outline` 知识图谱规划 → 流式 `generate` → `critic` 独立审校 → `validate` 确定性编排与实时思考可视化 | `src/lib/ai-agent.ts`、`src/app/api/quizzes/generate-stream/route.ts` |
| **编辑器 AI 协同** | 单题「AI 换一题 / 提高难度 / 降低难度 / 质检润色」、公式/代码实时预览、Rubric 配平编辑 | `src/app/teacher/quizzes/[id]/edit/quiz-editor.tsx` |
| **简答题 Rubric 评阅** | 逐点语义打分 + 分数强制 Clamp + 置信度标注 + 教师人工复核改分与总分事务重算 | `src/lib/ai-grader.ts`、`src/components/teacher-review-panel.tsx` |
| **公式与代码块渲染** | 安全 AST 解析 + KaTeX（`trust: false`）+ 代码块高亮，严禁正文 `dangerouslySetInnerHTML` | `src/lib/rich-text-parser.ts`、`src/components/rich-text.tsx` |
| **AI 错题导师** | 学生成绩页按题展开流式苏格拉底启发对话（最多 6 轮 + 快捷提问芯片） | `src/components/student-tutor.tsx` |
| **实时课堂投屏大屏** | 深色高对比投影界面 + SSE 实时跳动人数/均分/及格率/动态流/逐题掌握榜 + 匿名切换 | `src/app/teacher/quizzes/[id]/live/page.tsx` |
| **学情雷达与闭环** | 修复同名知识点未聚合 Bug，新增分数段柱状图、60% 警戒雷达图、AI 3 分钟讲评提纲与「薄弱点一键生成巩固测验」 | `src/components/analytics-charts.tsx`、`src/components/ai-diagnosis-panel.tsx` |
| **一键复现与量化评测** | Docker 启动自动迁移/Seed、`pnpm test:eval` 离线+在线基准报告 | `scripts/bootstrap-db.mjs`、`scripts/eval-ai.mjs` |

---

## 四、验证与评测证据

```bash
pnpm test             # 57 项单元测试全部通过
pnpm test:eval        # 6 大维度 19/19 离线确定性评测 100% 通过
pnpm typecheck        # TypeScript 零错误
pnpm build            # Next.js 16 standalone 生产构建通过
pnpm test:smoke       # 端到端 HTTP 冒烟回归（需先启动服务与 MySQL）
```

> 使用真实模型运行 `node scripts/eval-ai.mjs --live` 可现场测得 4 阶段 Agent 耗时、总分守恒、Critic 修订数与简答题 Rubric 试评结果。

---

## 五、工程约束与安全边界

- 仓库根目录 [AGENTS.md](AGENTS.md) 明确记录了所有架构红线与 Vibe Coding 协作规范；
- **Assessment Schema 单一真相源**：所有 AI 输出经 JSON 提取 → 归一化 → Zod 校验 → 服务端分值与 Rubric 重算四道防线；
- **答案与评分标准隔离**：学生作答前通过 `toPublicQuiz()` 显式剥离 `answer`、`explanation`、`rubric`、`criticNote`、`aiDiagnosis`；
- **禁止假 AI 降级**：未配置 `AI_API_KEY` 时明确报错，简答题网络异常标记 `confidence: "low"` 并交由教师人工复核；
- **时间与安全**：数据库 UTC `DATETIME(3)` 存储，展示与导出按 `Asia/Shanghai`；密码使用 `scrypt`，会话仅存 SHA-256 哈希，CSV 导出防公式注入转义。

## 六、提交材料

- [作品介绍文档（PDF）](提交材料/智测云-作品介绍文档.pdf)
- [技术文档（PDF · 14 页，≤30 页上限）](提交材料/智测云-技术文档.pdf)
- [AI 协同 Prompt 演进记录（Markdown）](提交材料/智测云-AI协同Prompt演进记录.md) ｜ [PDF](提交材料/智测云-AI协同Prompt演进记录.pdf)
- [国赛演示视频脚本（7 分 05 秒逐字稿 · 1080p）](提交材料/智测云-国赛演示视频脚本.md)
- [国赛提交说明与 4 门演示课程入口](提交材料/智测云-提交说明.md)
- [系统架构与核心设计](docs/architecture.md)
- [完整 AI 对话历史（省赛留档）](提交材料/智测云-完整对话历史.md)
