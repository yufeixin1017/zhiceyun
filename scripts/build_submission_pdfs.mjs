import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const OUT = path.join(ROOT, "提交材料");
const IMAGES = path.join(OUT, "images");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 9228;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function imgUri(name) {
  const full = path.join(IMAGES, name);
  const ext = name.endsWith(".svg") ? "svg+xml" : "png";
  const b64 = fs.readFileSync(full).toString("base64");
  return `data:image/${ext};base64,${b64}`;
}

const BASE_CSS = `
  @page {
    size: A4 portrait;
    margin: 16mm 15mm 16mm 15mm;
  }
  @page :first {
    margin: 0;
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", -apple-system, sans-serif;
    color: #1F2937;
    font-size: 9.6pt;
    line-height: 1.56;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  code, pre {
    font-family: "Menlo", "SF Mono", "Monaco", monospace;
  }
  code {
    background: #F2F5FA;
    color: #005BB5;
    padding: 0.6pt 3.5pt;
    border-radius: 3pt;
    font-size: 8.4pt;
    word-break: break-word;
  }
  pre {
    background: #1C1C1E;
    color: #E2E8F0;
    padding: 9pt 11pt;
    border-radius: 6pt;
    font-size: 7.9pt;
    line-height: 1.48;
    overflow-wrap: break-word;
    white-space: pre-wrap;
    margin: 7pt 0 9pt 0;
    break-inside: avoid;
    border-left: 3pt solid #0071E3;
  }
  pre code {
    background: none;
    color: inherit;
    padding: 0;
    font-size: inherit;
  }

  /* Cover page */
  .cover {
    width: 210mm;
    height: 297mm;
    position: relative;
    padding: 26mm 22mm 22mm 22mm;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    background: linear-gradient(148deg, #FFFFFF 0%, #F5F5F7 48%, #FFFFFF 100%);
    page-break-after: always;
    overflow: hidden;
  }
  .cover-accent {
    position: absolute;
    top: -42mm;
    right: -36mm;
    width: 140mm;
    height: 140mm;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(0,113,227,0.16) 0%, rgba(88,86,214,0.03) 68%, transparent 72%);
  }
  .cover-accent-2 {
    position: absolute;
    bottom: -30mm;
    left: -26mm;
    width: 110mm;
    height: 110mm;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(14,159,132,0.12) 0%, transparent 70%);
  }
  .cover-stripe {
    position: absolute;
    top: 0; left: 0; right: 0;
    height: 5mm;
    background: linear-gradient(90deg, #0071E3 0%, #5856D6 55%, #0E9F84 100%);
  }
  .cover-top { position: relative; z-index: 2; }
  .cover-badge {
    display: inline-block;
    background: #FFFFFF;
    border: 1px solid #D5DCF4;
    color: #0071E3;
    font-size: 8.6pt;
    font-weight: 700;
    padding: 4pt 11pt;
    border-radius: 999px;
    letter-spacing: 0.4pt;
    margin-bottom: 18mm;
  }
  .cover-brand {
    font-size: 42pt;
    font-weight: 800;
    letter-spacing: 1pt;
    color: #005BB5;
    margin: 0 0 6pt 0;
    line-height: 1.1;
  }
  .cover-sub {
    font-size: 16.5pt;
    font-weight: 700;
    color: #1D1D1F;
    margin: 0 0 10pt 0;
    line-height: 1.38;
  }
  .cover-doc-type {
    display: inline-block;
    margin-top: 8pt;
    background: #0071E3;
    color: #FFFFFF;
    font-size: 12pt;
    font-weight: 700;
    padding: 6pt 18pt;
    border-radius: 8pt;
    letter-spacing: 2pt;
  }
  .cover-desc {
    margin-top: 14mm;
    font-size: 10.2pt;
    color: #4B5568;
    line-height: 1.72;
    max-width: 152mm;
  }
  .cover-metrics {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8pt;
    margin-top: 14mm;
    position: relative;
    z-index: 2;
  }
  .cover-metric {
    background: rgba(255,255,255,0.92);
    border: 1px solid #DCE2F5;
    border-radius: 8pt;
    padding: 9pt 10pt;
  }
  .cover-metric .num {
    font-size: 16pt;
    font-weight: 800;
    color: #0071E3;
    line-height: 1.15;
  }
  .cover-metric .lbl {
    font-size: 7.7pt;
    color: #64748B;
    margin-top: 3pt;
  }
  .cover-meta {
    position: relative;
    z-index: 2;
    background: rgba(255,255,255,0.94);
    border: 1px solid #D8DFF3;
    border-radius: 10pt;
    padding: 10pt 14pt;
  }
  .cover-meta table { margin: 0; border: none; font-size: 8.8pt; }
  .cover-meta td {
    border: none;
    border-bottom: 1px solid #EEF1FA;
    padding: 4.5pt 6pt;
    background: transparent !important;
  }
  .cover-meta tr:last-child td { border-bottom: none; }
  .cover-meta td:first-child {
    width: 30mm;
    font-weight: 700;
    color: #0071E3;
  }
  .cover-footer {
    position: relative;
    z-index: 2;
    font-size: 8pt;
    color: #64748B;
    display: flex;
    justify-content: space-between;
    border-top: 1px solid #DCE2F5;
    padding-top: 8pt;
    margin-top: 10pt;
  }

  /* Headings */
  h1 {
    font-size: 15.5pt;
    font-weight: 800;
    color: #1D1D1F;
    margin: 14pt 0 7pt 0;
    padding: 0 0 5pt 9pt;
    border-left: 3.5pt solid #0071E3;
    border-bottom: 1px solid #E5E9F6;
    break-after: avoid;
    page-break-after: avoid;
  }
  h1 .sec-no {
    color: #0071E3;
    margin-right: 5pt;
  }
  h2 {
    font-size: 11.4pt;
    font-weight: 700;
    color: #2A3561;
    margin: 11pt 0 5pt 0;
    break-after: avoid;
    page-break-after: avoid;
  }
  h3 {
    font-size: 9.8pt;
    font-weight: 700;
    color: #0071E3;
    margin: 8pt 0 3.5pt 0;
    break-after: avoid;
    page-break-after: avoid;
  }
  p { margin: 0 0 5.5pt 0; text-align: justify; }
  ul, ol { margin: 3pt 0 6pt 0; padding-left: 16pt; }
  li { margin-bottom: 2.5pt; }
  .page-break { page-break-before: always; break-before: page; }

  /* Tables */
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 6pt 0 9pt 0;
    font-size: 8.4pt;
    line-height: 1.42;
  }
  thead { display: table-header-group; }
  tr { break-inside: avoid; page-break-inside: avoid; }
  th {
    background: #0071E3;
    color: #FFFFFF;
    font-weight: 700;
    text-align: left;
    padding: 5.5pt 6.5pt;
    border: 0.6pt solid #0064C9;
  }
  td {
    padding: 4.8pt 6.5pt;
    border: 0.6pt solid #DCE2F2;
    vertical-align: top;
    word-break: break-word;
  }
  tbody tr:nth-child(even) td { background: #F8FAFC; }
  tbody.tight-td td { padding: 3.1pt 5pt; }
  th, td { word-break: break-word; }
  th:first-child, td:first-child { white-space: nowrap; }
  table.wrap-first th:first-child, table.wrap-first td:first-child { white-space: normal; }

  /* Cards & callouts */
  .callout {
    background: #F2F7FD;
    border-left: 3pt solid #0071E3;
    border-radius: 0 6pt 6pt 0;
    padding: 7pt 10pt;
    margin: 6pt 0 8pt 0;
    font-size: 8.9pt;
    color: #253052;
    break-inside: avoid;
  }
  .callout.green {
    background: #ECFDF5;
    border-left-color: #0E9F84;
    color: #064E3B;
  }
  .callout.amber {
    background: #FFFBEB;
    border-left-color: #D97706;
    color: #78350F;
  }
  .callout strong { color: inherit; }

  .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8pt; margin: 6pt 0 8pt 0; }
  .grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8pt; margin: 6pt 0 8pt 0; }
  .grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 7pt; margin: 6pt 0 8pt 0; }
  .card {
    background: #FFFFFF;
    border: 0.8pt solid #DCE2F2;
    border-radius: 7pt;
    padding: 8pt 9.5pt;
    break-inside: avoid;
  }
  .card-title { font-size: 9.2pt; font-weight: 700; color: #005BB5; margin-bottom: 3pt; }
  .card p { font-size: 8.3pt; color: #475569; margin: 0; line-height: 1.48; }
  .kpi {
    background: linear-gradient(180deg, #FFFFFF 0%, #F5F8FC 100%);
    border: 0.8pt solid #D5DCF4;
    border-radius: 7pt;
    padding: 7.5pt 8pt;
    text-align: center;
    break-inside: avoid;
  }
  .kpi .v { font-size: 15pt; font-weight: 800; color: #0071E3; line-height: 1.15; }
  .kpi .k { font-size: 7.7pt; color: #64748B; margin-top: 2pt; }

  /* Figures */
  figure {
    margin: 7pt 0 9pt 0;
    text-align: center;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  figure img {
    max-width: 100%;
    height: auto;
    border: 0.7pt solid #DCE2F2;
    border-radius: 6pt;
    box-shadow: 0 2pt 8pt rgba(32,42,68,0.06);
  }
  figure img.no-border { border: none; box-shadow: none; }
  figcaption {
    font-size: 8pt;
    color: #64748B;
    margin-top: 4pt;
    text-align: center;
  }

  /* Prompt dialogue bubbles */
  .bubble {
    border-radius: 7pt;
    padding: 7.5pt 10pt;
    margin: 5pt 0 6pt 0;
    break-inside: avoid;
    font-size: 8.7pt;
    line-height: 1.5;
  }
  .bubble-user {
    background: #EAF3FD;
    border: 0.7pt solid #CFD5F5;
    border-left: 3pt solid #0071E3;
  }
  .bubble-ai {
    background: #F6FAF9;
    border: 0.7pt solid #CBEAE3;
    border-left: 3pt solid #0E9F84;
  }
  .bubble-label {
    font-size: 7.5pt;
    font-weight: 700;
    letter-spacing: 0.3pt;
    text-transform: uppercase;
    margin-bottom: 3pt;
    color: #0071E3;
  }
  .bubble-ai .bubble-label { color: #0D6E5C; }
  .pill {
    display: inline-block;
    font-size: 7.4pt;
    font-weight: 700;
    padding: 1pt 5.5pt;
    border-radius: 999px;
    background: #EAF3FD;
    color: #0071E3;
    margin-right: 3pt;
  }
  .pill.green { background: #E6F7F3; color: #0D6E5C; }
  .pill.amber { background: #FEF3C7; color: #92400E; }
  .muted { color: #64748B; font-size: 8.3pt; }
  .toc-row {
    display: flex;
    justify-content: space-between;
    border-bottom: 1px dotted #CBD5E1;
    padding: 3.5pt 0;
    font-size: 9pt;
  }
  .toc-row strong { color: #1D1D1F; }
  .toc-row span { color: #0071E3; font-weight: 600; }
`;

function wrapHtml(title, bodyHtml) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>${BASE_CSS}</style>
</head>
<body>${bodyHtml}</body>
</html>`;
}

function buildIntroHtml() {
  return wrapHtml("智测云 V2 作品介绍文档", `
  <section class="cover">
    <div class="cover-stripe"></div>
    <div class="cover-accent"></div>
    <div class="cover-accent-2"></div>
    <div class="cover-top">
      <div class="cover-badge">2026 第九届传智杯 · 全国总决赛（AI 创新应用挑战赛）</div>
      <div class="cover-brand">智测云 V2</div>
      <div class="cover-sub">面向高校课堂的 AI 随堂测验生成、<br/>智能评阅与学情诊断闭环平台</div>
      <div class="cover-doc-type">作 品 介 绍 文 档</div>
      <p class="cover-desc">
        从省赛原型全面跃迁至国赛 V2 生产级教学闭环：拖拽上传 <strong>PPT / PPTX / PDF / DOCX / Markdown</strong> 课件，
        由四阶段可观测出题流程完成知识梳理、结构化命题与<strong>独立验算质检</strong>；
        覆盖单选、多选、判断、填空与<strong>简答题按评分要点评阅及教师复核</strong>；
        配套深色高对比课堂投屏大屏、60% 警戒线知识点雷达图、AI 3 分钟讲评提纲与薄弱点一键巩固，以及启发式错题辅导。
      </p>
      <div class="cover-metrics">
        <div class="cover-metric"><div class="num">5 步</div><div class="lbl">教→测→评→诊→补闭环</div></div>
        <div class="cover-metric"><div class="num">50 MB</div><div class="lbl">多格式课件直传（含旧 .ppt）</div></div>
        <div class="cover-metric"><div class="num">57/57</div><div class="lbl">全量单元测试通过</div></div>
        <div class="cover-metric"><div class="num">19/19</div><div class="lbl">离线评测基准通过率</div></div>
      </div>
    </div>
    <div>
      <div class="cover-meta">
        <table>
          <tr><td>作品名称</td><td>智测云 V2 —— 面向高校课堂的 AI 随堂测验生成、智能评阅与学情诊断平台</td></tr>
          <tr><td>参赛赛道</td><td>AI 创新应用挑战赛（全国高校 Vibe Coding 开发挑战赛 · 个人赛）</td></tr>
          <tr><td>推荐方向</td><td>方向四：低代码与智能表单生成引擎</td></tr>
          <tr><td>代码仓库</td><td>https://github.com/yufeixin1017/zhiceyun（52 次细粒度语义化提交）</td></tr>
          <tr><td>公网演示</td><td>https://luis-gratuit-validation-iii.trycloudflare.com（评审账号 <code>16666666666</code> / <code>qwer@1234</code>）</td></tr>
          <tr><td>文档版本</td><td>国赛总决赛 V2 版 · 2026 年 12 月</td></tr>
        </table>
      </div>
      <div class="cover-footer">
        <span>智测云项目组 · 原创独立开发</span>
        <span>截止日期：2026 年 12 月 27 日 15:00</span>
      </div>
    </div>
  </section>

  <h1><span class="sec-no">01</span>项目详情及使用方式</h1>
  <h2>1.1 项目定位与核心价值</h2>
  <p>传统高校随堂测验工具往往只是“加了 AI 按钮的问卷星”：只支持纯文本粘贴、只支持客观题、出题过程像黑盒、考完只有静态分数，教师仍然不知道下一分钟该讲什么。<strong>智测云 V2</strong> 围绕真实高校课堂打造完整闭环——<strong>教（课件直传）→ 测（扫码作答）→ 评（客观精确判分 + 简答要点评阅 + 人工复核）→ 诊（雷达诊断 + 3 分钟讲评提纲）→ 补（一键生成薄弱点巩固测验）</strong>，让每一份随堂检测真正驱动下一分钟的课堂讲解。</p>

  <div class="grid-4">
    <div class="kpi"><div class="v">4 门</div><div class="k">线上完整专业课演示</div></div>
    <div class="kpi"><div class="v">24 人次</div><div class="k">覆盖 5 档分数分布</div></div>
    <div class="kpi"><div class="v">2 秒</div><div class="k">投屏大屏公网实时同步</div></div>
    <div class="kpi"><div class="v">1 分钟</div><div class="k">Docker 一键启动复现</div></div>
  </div>

  <h2>1.2 完整使用流程</h2>
  <table>
    <thead><tr><th style="width:14%">环节</th><th style="width:45%">教师操作（需登录鉴权）</th><th style="width:41%">学生操作（免登录 · 手机优先）</th></tr></thead>
    <tbody>
      <tr><td><strong>1. 备课导入</strong></td><td>拖拽上传 50MB 内 PDF / PPT / PPTX / DOCX / MD / TXT 课件，自动按页提取讲义（最多 30,000 字），勾选单选/多选/判断/填空/简答与限时。</td><td>无需操作。</td></tr>
      <tr><td><strong>2. 协同出题</strong></td><td>在独立全宽 4 步进度页实时观看知识点提炼、题目卡片流式生成、独立质检修订与分值配平（总分严格 100 分）。</td><td>无需操作。</td></tr>
      <tr><td><strong>3. 审校发布</strong></td><td>查看质检优化摘要与认知层级分布，一键预览公式/代码块，支持单题“换一题/提高难度/降低难度/润色”与评分要点编辑。</td><td>无需操作。</td></tr>
      <tr><td><strong>4. 投屏施测</strong></td><td>点击“开启课堂投屏”进入深色高对比全屏大屏，实时监控提交人数、均分、及格率与逐题掌握榜，支持实名/匿名切换。</td><td>手机扫码进入作答页，填写姓名与学号完成作答（提交前服务端严格剥离答案与评分要点）。</td></tr>
      <tr><td><strong>5. 评阅复核</strong></td><td>客观题自动计分；简答题按评分要点逐点语义初评并标注置信度，教师可手动改分写评语并在事务中自动重算总分。</td><td>即时查看总分、完整 A/B/C/D 选项、红绿对错标识、简答题逐点得分，并可向 AI 错题辅导追问。</td></tr>
      <tr><td><strong>6. 诊断巩固</strong></td><td>查看分数分布柱状图、60% 警戒线知识点雷达图、AI 班级诊断与 3 分钟讲评提纲；导出防注入 CSV，或一键针对薄弱点生成巩固测验。</td><td>根据反馈巩固薄弱概念，参加下一轮巩固检测。</td></tr>
    </tbody>
  </table>

  <h2>1.3 评审体验入口与预置旗舰课程</h2>
  <div class="callout green">
    <strong>公网演示地址：</strong><code>https://luis-gratuit-validation-iii.trycloudflare.com</code>　｜　
    <strong>测试教师账号：</strong>手机号 <code>16666666666</code>　｜　<strong>密码：</strong><code>qwer@1234</code><br/>
    <span class="muted">健康检查：<code>/api/health</code> 实时返回 <code>{"status":"ok","database":"connected","aiConfigured":true}</code>；学生端免登录直接作答。</span>
  </div>
  <p>测试账号下已通过<strong>真实课件上传 → 真实大模型 4 阶段出题与质检 → 6 名虚拟学生作答（陈明、李华、王芳、赵磊、刘洋、周宁，学号 20260001–20260006）→ 简答题 AI 评阅与人工复核 → AI 班级诊断</strong>全链路生成 4 门计算机专业课测验：</p>
  <table>
    <thead><tr><th style="width:16%">课程</th><th style="width:36%">测验标题</th><th style="width:20%">数据规模</th><th style="width:28%">演示看点</th></tr></thead>
    <tbody>
      <tr><td><strong>操作系统</strong></td><td>进程调度、死锁条件与页面置换随堂测验</td><td>6 题 · 6 份作答</td><td>含 2 道 LaTeX 公式题、质检优化 3 处、王芳教师复核 12/16、完整 AI 诊断与雷达图</td></tr>
      <tr><td><strong>计算机网络</strong></td><td>UDP 首部、TCP 三次握手与拥塞控制随堂测验</td><td>6 题 · 6 份作答</td><td>覆盖协议计算防幻觉场景、完整选项对比与红绿错题标识、已生成 AI 诊断</td></tr>
      <tr><td><strong>数据结构</strong></td><td>栈、队列与二叉树复杂度分析随堂测验</td><td>6 题 · 6 份作答</td><td>含 2 道公式题、质检优化 1 处、含超时提交状态样例、已生成 AI 诊断</td></tr>
      <tr><td><strong>机器学习导论</strong></td><td>过拟合、正则化与梯度下降随堂测验</td><td>6 题 · 6 份作答</td><td>含 2 道公式题、质检优化 1 处、含超时提交状态样例、已生成 AI 诊断</td></tr>
    </tbody>
  </table>

  <div class="page-break"></div>
  <h1><span class="sec-no">02</span>项目核心亮点（V1 省赛 → V2 国赛全面跃迁）</h1>
  <div class="grid-2">
    <div class="card">
      <div class="card-title">亮点 1 · 多格式课件直传（兼容旧版 .ppt）</div>
      <p>支持 <strong>50MB</strong> 以内 PDF、PPT、PPTX、DOCX、Markdown 与 TXT 自动提取，按页保留幻灯片结构，上限放宽至 <strong>30,000 字</strong>。专门引入纯 JS <code>cfb</code> 解析器攻克高校教师常见的旧版二进制 OLE2 <code>.ppt</code> 课件，并兼容改后缀名的 ZIP 课件。</p>
    </div>
    <div class="card">
      <div class="card-title">亮点 2 · 4 步可视化出题与独立验算质检</div>
      <p>告别黑盒转圈，点击生成即进入独立全宽进度页，实时呈现 <strong>知识梳理 → 流式出题（可读题目卡片）→ 独立质检 → 校验编排</strong>。质检环节强制“先不看草稿独立验算再比对”，有效拦截数值计算与协议首部类幻觉。</p>
    </div>
    <div class="card">
      <div class="card-title">亮点 3 · 简答题评分要点评阅 + 人工复核</div>
      <p>突破客观题局限，自动生成可核验评分要点（合计严格等于本题满分），基于语义等价理解逐点初评并标注高/中/低置信度；服务端强制钳位防越界，低置信度或存疑答案由教师随时改分，事务内自动重算总分与全班统计。</p>
    </div>
    <div class="card">
      <div class="card-title">亮点 4 · 深色课堂投屏 + 雷达诊断一键巩固</div>
      <p>配备高对比度大屏投屏模式（支持实名/匿名保护切换），绕开公网隧道缓冲实现 <strong>2 秒实时同步</strong>；提供分数段分布柱状图、带 60% 警戒线的知识点雷达图、AI 3 分钟讲评提纲，点击即可带薄弱知识点生成巩固测验。</p>
    </div>
    <div class="card">
      <div class="card-title">亮点 5 · 公式代码安全渲染与启发式错题辅导</div>
      <p>自建安全 AST 解析器配合 KaTeX（<code>trust: false</code>），严禁对正文使用 <code>dangerouslySetInnerHTML</code>，清爽排版数学公式与代码块；学生错题下可直接追问 AI 辅导，最多 6 轮启发推导而非直接甩答案。</p>
    </div>
    <div class="card">
      <div class="card-title">亮点 6 · 1 分钟 Docker 一键复现与量化评测</div>
      <p>容器启动自动执行 <code>001–006</code> 幂等迁移与可选演示数据初始化；配套 <strong>57 项单元测试</strong>与 <strong>19 项离线确定性评测脚本</strong>（支持 <code>--live</code> 实测真实模型），让评审在 1 分钟内完整验证全部能力。</p>
    </div>
  </div>

  <h1><span class="sec-no">03</span>AI 技术落地使用情况概述</h1>
  <p>项目在生产环境真实接入 OpenAI 兼容大模型接口（线上由 DeepSeek 模型实时驱动），<strong>绝不使用预置假题或固定脚本冒充 AI 输出</strong>。在没有配置 <code>AI_API_KEY</code> 时，系统会明确报错或把主观题评阅标记为“低置信度待人工复核”，严格守住诚实与可用边界。</p>
  <h2>3.1 真实落地中的典型问题与工程化解</h2>
  <table>
    <thead><tr><th style="width:28%">真实落地问题</th><th style="width:42%">工程处理方案</th><th style="width:30%">实测验证结果</th></tr></thead>
    <tbody>
      <tr><td>模型字段漂移（返回 <code>question</code>/<code>title</code> 导致 <code>stem</code> 校验失败）</td><td>构建“提取 JSON → 别名归一化 → Zod 强校验 → 确定性排序配分”四道防线，不放松业务校验</td><td>19/19 离线评测中“畸形 JSON 归一化” 6/6 全通</td></tr>
      <tr><td>数值计算与协议题出现幻觉（如 UDP <code>0x0032</code> 总长误判为 58）</td><td>升级独立质检 Prompt：禁止先锚定草稿答案，强制先独立推演计算再逐项比对，低温 0.1</td><td>线上《操作系统》主动修正 3 处，《数据结构》《机器学习》各修正 1 处</td></tr>
      <tr><td>简答题提示词注入与分数越界风险</td><td>三引号隔离作答文本并明令忽略评分指令；服务端 <code>clampRubricDetails()</code> 强制锁定 <code>[0, maxScore]</code></td><td>单测验证返回 999 / -3 分均被严格钳位，总分守恒</td></tr>
      <tr><td>同名知识点表述分裂导致雷达图裂变</td><td>在 <code>analytics.ts</code> 对知识点执行标准化去重聚合，并放宽雷达图长标签画布</td><td>4 门线上课程均精准聚类，无重复知识点行</td></tr>
    </tbody>
  </table>

  <h2>3.2 Vibe Coding 主动驾驭方法论</h2>
  <p>项目并非零散粘贴代码，而是先在仓库根目录沉淀 <code>AGENTS.md</code> 工程红线文件，明确 Schema 单一真相源、答案隔离、禁止假 AI 降级、多教师鉴权与原子化验证纪律；再通过 <strong>52 次细粒度语义化 Git 提交</strong>逐步演进至 V2 完整形态。详细人机协同过程见配套《智测云-AI协同Prompt演进记录》。</p>

  <h1><span class="sec-no">04</span>项目涉及的关键技术</h1>
  <table>
    <thead><tr><th style="width:24%">技术维度</th><th style="width:76%">V2 关键实现与工程亮点</th></tr></thead>
    <tbody>
      <tr><td><strong>全栈应用框架</strong></td><td>Next.js 16 App Router（<code>standalone</code> 生产构建）+ React + TypeScript 严格模式，共 19 个 API 路由与 13 个业务页面。</td></tr>
      <tr><td><strong>结构化校验</strong></td><td>Zod 强约束 5 类题型、布鲁姆认知层级、评分要点合计守恒与诊断报告；严禁模型输出 HTML/JSX。</td></tr>
      <tr><td><strong>课件解析引擎</strong></td><td>纯 JS 组合方案：<code>unpdf</code>（PDF）+ <code>jszip</code>（PPTX/DOCX）+ <code>cfb</code>（旧版二进制 OLE2 <code>.ppt</code>），上限 50MB / 30,000 字。</td></tr>
      <tr><td><strong>多阶段 Agent</strong></td><td><code>src/lib/ai-agent.ts</code> 实现 SSE 四阶段流水线（知识蓝图 → 流式命题 → 独立质检 → 校验编排）与增量可读题目提取器。</td></tr>
      <tr><td><strong>语义评阅与辅导</strong></td><td><code>src/lib/ai-grader.ts</code> 实现防注入 Rubric 语义评阅、低置信度安全回退与最多 6 轮流式启发式错题辅导。</td></tr>
      <tr><td><strong>富文本安全渲染</strong></td><td>自建 AST 解析器 + KaTeX <code>renderToString(..., { trust: false })</code>，零原始 HTML 注入风险。</td></tr>
      <tr><td><strong>数据与一致性</strong></td><td>MySQL 8 + Drizzle ORM + <code>mysql2</code>，<code>001–006</code> 幂等迁移，建卷/交卷/复核改分全部包裹在数据库事务内。</td></tr>
      <tr><td><strong>认证与安全隔离</strong></td><td><code>scrypt</code> 密码哈希 + SHA-256 会话哈希 + HttpOnly Cookie；<code>toPublicQuiz()</code> 彻底隔离未提交学生答案；CSV 防公式注入。</td></tr>
      <tr><td><strong>公网实时与部署</strong></td><td><code>?mode=json</code>（<code>no-store</code>）2 秒轮询穿透 Cloudflare Tunnel；Docker Compose 1 分钟一键启动与 <code>/api/health</code> 探针。</td></tr>
    </tbody>
  </table>

  <div class="callout">
    <strong>时间与数据一致性规范：</strong>数据库统一使用 UTC <code>DATETIME(3)</code> 存储，前端展示与 CSV 导出统一转换为北京时间（<code>Asia/Shanghai</code>）；工作台问候语通过 <code>Intl.DateTimeFormat</code> 按北京时间动态显示“上午好 / 中午好 / 下午好 / 晚上好”。
  </div>

  <div class="page-break"></div>
  <h1><span class="sec-no">05</span>系统总体架构与业务闭环</h1>
  <p>下图完整展示了智测云 V2 在教师端、学生端、Next.js 16 服务端核心防线、OpenAI 兼容大模型接口、MySQL 8 事务存储与 Docker 一键部署之间的职责边界与数据流向：</p>
  <figure>
    <img src="${imgUri("architecture.png")}" alt="智测云 V2 系统总体架构图" />
    <figcaption>图 1：智测云 V2 系统总体架构与「教 · 测 · 评 · 诊 · 补」完整教学闭环</figcaption>
  </figure>
  <div class="grid-3">
    <div class="card"><div class="card-title">AI 负责理解与生成</div><p>承担课件知识点提炼、多题型草稿生成、独立验算质检、简答题语义评阅、班级诊断与启发式辅导。</p></div>
    <div class="card"><div class="card-title">代码守住底线与守恒</div><p>确定性算法负责 Schema 校验、分值配平 100 分、Rubric 钳位、权限隔离、事务写入与时区换算。</p></div>
    <div class="card"><div class="card-title">教师掌握最终决策权</div><p>所有 AI 出题需审核发布，低置信度主观题高亮待审，人工改分即刻同步全班统计与导出报表。</p></div>
  </div>

  <div class="page-break"></div>
  <h1><span class="sec-no">06</span>界面实景：产品首页与教师工作台</h1>
  <figure>
    <img src="${imgUri("home.png")}" alt="智测云 V2 产品首页" style="max-height:112mm" />
    <figcaption>图 2：智测云 V2 产品首页——聚焦“从讲义到反馈，一节课看见掌握”核心价值，精简导航直达工作台</figcaption>
  </figure>
  <figure>
    <img src="${imgUri("dashboard.png")}" alt="教师工作台" style="max-height:112mm" />
    <figcaption>图 3：Apple SwiftUI 风格教师工作台——按北京时间动态问候，毛玻璃导航与胶囊按钮汇总测验数量、累计作答与平均得分率</figcaption>
  </figure>

  <div class="page-break"></div>
  <h1><span class="sec-no">07</span>界面实景：多格式课件创建与实时课堂投屏</h1>
  <figure>
    <img src="${imgUri("create-quiz.png")}" alt="创建随堂测验页" style="max-height:122mm" />
    <figcaption>图 4：创建随堂测验——支持 50MB 多格式课件拖拽直传（含旧版 .ppt）、30,000 字讲义与 5 大题型（含简答题）</figcaption>
  </figure>
  <figure>
    <img src="${imgUri("live-screen.png")}" alt="实时课堂投屏大屏" style="max-height:106mm" />
    <figcaption>图 5：深色高对比实时课堂投屏大屏——2 秒公网实时同步提交人数、均分、及格率、逐题掌握率与实名/匿名动态流</figcaption>
  </figure>

  <div class="page-break"></div>
  <h1><span class="sec-no">08</span>界面实景：AI 学情诊断与可视化图表</h1>
  <figure>
    <img src="${imgUri("teacher-stats-view.png")}" alt="教师班级学情统计页" style="max-height:224mm" />
    <figcaption>图 6：测验结果与诊断分析页（SwiftUI 视觉升级版）——集成大屏投屏入口、AI 班级学情诊断、典型共性误区、3 分钟讲评提纲、一键生成巩固测验、5 档分数分布柱状图及带 60% 警戒线的知识点雷达图</figcaption>
  </figure>

  <div class="page-break"></div>
  <h1><span class="sec-no">09</span>界面实景：学生作答、完整选项与简答题复核</h1>
  <figure>
    <img src="${imgUri("student-quiz.png")}" alt="学生作答页" style="max-height:112mm" />
    <figcaption>图 7：学生免登录作答页——移动端友好排版，提交前服务端严格剥离标准答案与评分要点，杜绝作弊与泄露</figcaption>
  </figure>
  <figure>
    <img src="${imgUri("submission-review.png")}" alt="教师查看学生作答详情" style="max-height:112mm" />
    <figcaption>图 8：教师查看学生逐题作答详情（王芳）——完整呈现所有选项、红绿对错标识、KaTeX 数学公式与 Xcode Dark 风格代码块</figcaption>
  </figure>

  <div class="page-break"></div>
  <h1><span class="sec-no">10</span>项目实景补充及发表、获奖与原创说明</h1>
  <figure>
    <img src="${imgUri("submission-short-answer.png")}" alt="简答题评分与教师人工复核" style="max-height:74mm" />
    <figcaption>图 9：简答题 AI 逐点评分与教师人工复核视图（王芳）——完整呈现参考答案、2 项评分要点、置信度胶囊、AI 总评与“采纳 / 人工改分”操作（18/25 分）</figcaption>
  </figure>
  <figure>
    <img src="${imgUri("login.png")}" alt="教师登录页" style="max-height:58mm" />
    <figcaption>图 10：教师手机号登录入口——密码经 scrypt 哈希保存，会话令牌在库中仅存 SHA-256 哈希，支持多教师数据完全隔离</figcaption>
  </figure>

  <h2 style="margin-top:8pt">10.1 获奖与晋级情况说明</h2>
  <p style="font-size:8.9pt">本项目省赛版曾获 <strong>2026 第九届传智杯 AI 创新应用挑战赛省赛三等奖</strong>并晋级全国总决赛。在此基础上面向国赛评审标准完成了 V2 全面升级（新增多格式课件含旧版 <code>.ppt</code> 解析、4 阶段可观测出题与独立验算质检、简答题语义评阅与教师复核、深色实时课堂投屏、雷达诊断与一键巩固、启发式错题辅导、Docker 1 分钟一键复现与 19 项量化评测体系）。截至本材料提交时，本项目未公开发表论文。</p>

  <h2 style="margin-top:7pt">10.2 原创性与非二次开发声明</h2>
  <p style="font-size:8.9pt">本项目自空工作区独立原创开发，不基于任何既有开源测验平台或商业产品二次修改。仓库保留 <strong>52 次</strong>连续、细粒度的语义化 Git 提交历史，所有核心架构决策、关键 Bug 排查与回归验证结果均公开可追溯。</p>

  <h2 style="margin-top:7pt">10.3 访问与核验入口</h2>
  <ul style="font-size:8.9pt">
    <li><strong>GitHub 代码仓库（Public）：</strong><code>https://github.com/yufeixin1017/zhiceyun</code></li>
    <li><strong>公网演示站点：</strong><code>https://luis-gratuit-validation-iii.trycloudflare.com</code>（评审账号 <code>16666666666</code> / <code>qwer@1234</code>）</li>
    <li><strong>配套提交材料：</strong>技术文档（≤30 页 PDF）、AI 协同 Prompt 演进记录（原创 5 组工程级对话）、国赛演示视频（5–8 分钟 1080p MP4，含 ≥2 分钟 AI 协同过程复现展示）与提交说明。</li>
  </ul>
  `);
}

function buildTechHtml() {
  return wrapHtml("智测云 V2 技术文档", `
  <section class="cover">
    <div class="cover-stripe"></div>
    <div class="cover-accent"></div>
    <div class="cover-accent-2"></div>
    <div class="cover-top">
      <div class="cover-badge">2026 第九届传智杯 · 全国总决赛（AI 创新应用挑战赛 · ≤30 页）</div>
      <div class="cover-brand">智测云 V2</div>
      <div class="cover-sub">面向高校课堂的多阶段 Agent 随堂测评、<br/>语义评阅与学情诊断系统架构与技术白皮书</div>
      <div class="cover-doc-type">技 术 文 档</div>
      <p class="cover-desc">
        本文档严格对齐大赛官方五大评分维度，重点阐述三大核心工程命题：
        <strong>（1）意图控制策略</strong>（<code>AGENTS.md</code> 红线固化、Prompt 分层与独立验算 Critic 机制）；
        <strong>（2）架构设计与安全工程</strong>（Next.js 16 + Assessment Schema 单一真相源 + Rubric 硬钳位 + 三层多教师隔离）；
        <strong>（3）可复现性与量化评测</strong>（Docker 1 分钟一键启动、57/57 单元测试、19/19 离线评测与真实模型端到端基准）。
      </p>
      <div class="cover-metrics">
        <div class="cover-metric"><div class="num">52</div><div class="lbl">细粒度语义 Git 提交</div></div>
        <div class="cover-metric"><div class="num">32</div><div class="lbl">页面与 API 路由数</div></div>
        <div class="cover-metric"><div class="num">57 / 57</div><div class="lbl">单元测试（140ms）</div></div>
        <div class="cover-metric"><div class="num">19 / 19</div><div class="lbl">离线评测（100%）</div></div>
      </div>
    </div>
    <div>
      <div class="cover-meta">
        <table>
          <tr><td>技术栈</td><td>Next.js 16 (App Router / standalone) · React · TypeScript · Zod · Drizzle ORM · MySQL 8</td></tr>
          <tr><td>AI 与解析</td><td>OpenAI 兼容接口（DeepSeek 实测）· SSE 流式 Agent · <code>unpdf</code> · <code>jszip</code> · <code>cfb</code> · KaTeX</td></tr>
          <tr><td>工程规范</td><td><code>AGENTS.md</code> Spec-Driven 约束 · <code>001–006</code> 幂等迁移 · Docker Compose 一键编排</td></tr>
          <tr><td>仓库地址</td><td>https://github.com/yufeixin1017/zhiceyun</td></tr>
          <tr><td>公网演示</td><td>https://luis-gratuit-validation-iii.trycloudflare.com（<code>16666666666</code> / <code>qwer@1234</code>）</td></tr>
          <tr><td>文档版本</td><td>国赛 V2 正式版 · 2026 年 12 月</td></tr>
        </table>
      </div>
      <div class="cover-footer">
        <span>重点覆盖：意图控制策略 · 架构设计 · 可复现性论证</span>
        <span>智测云项目组</span>
      </div>
    </div>
  </section>

  <h1><span class="sec-no">目录</span>文档导航与官方评分维度对照索引</h1>
  <p>为便于评委快速定位核心技术证据，下表给出本技术文档各章节与官方五大评分维度的直接映射关系：</p>
  <table>
    <thead><tr><th style="width:24%">官方评分维度（权重）</th><th style="width:46%">核心考察要点</th><th style="width:30%">本文档对应章节</th></tr></thead>
    <tbody>
      <tr><td><strong>过程可复现性与演进链路（25%）</strong></td><td>开发过程透明、Prompt 历史完整、一键复现、非拼接代码</td><td>第 1、9、10 章（Docker + 评测 + 52 提交）</td></tr>
      <tr><td><strong>解题有效性与实用价值（25%）</strong></td><td>真实痛点清晰、面向高校课堂、形成完整产品闭环</td><td>第 1、2、7 章（五步闭环 + 4 门实测课）</td></tr>
      <tr><td><strong>方法创新性与意图控制（20%）</strong></td><td>方法创新、Prompt 工程精巧、主动驾驭 AI 智能体</td><td>第 4、5、6 章（<code>AGENTS.md</code> + 4 阶段 + 钳位）</td></tr>
      <tr><td><strong>工程质量与架构设计（15%）</strong></td><td>模块解耦清晰、无严重安全漏洞与死循环、易维护</td><td>第 3、4、8 章（隔离 + 事务 + 防注入）</td></tr>
      <tr><td><strong>用户体验与产品精细度（15%）</strong></td><td>界面美观、交互流畅、AI 流式状态与思考过程友好</td><td>第 5、7 章（独立进度页 + 投屏 + 雷达图）</td></tr>
    </tbody>
  </table>

  <h2>章节结构一览</h2>
  <div class="toc-row"><strong>第 1 章　项目概览、V1→V2 跃迁矩阵与验证基线</strong><span>核心指标 · 4 门实测课</span></div>
  <div class="toc-row"><strong>第 2 章　教学痛点分析与「教→测→评→诊→补」闭环设计</strong><span>场景边界 · 角色分离</span></div>
  <div class="toc-row"><strong>第 3 章　系统总体架构设计与技术栈选型</strong><span>矢量架构图 · 32 路由分层</span></div>
  <div class="toc-row"><strong>第 4 章　Assessment Schema 单一真相源与安全富文本渲染</strong><span>Zod · KaTeX trust:false</span></div>
  <div class="toc-row"><strong>第 5 章　意图控制策略与 4 阶段可观测 AI Agent 编排</strong><span>AGENTS.md · Critic 独立验算</span></div>
  <div class="toc-row"><strong>第 6 章　简答题 Rubric 语义评阅、安全钳位与启发式辅导</strong><span>防注入 · Clamp · 复核事务</span></div>
  <div class="toc-row"><strong>第 7 章　多格式课件解析引擎、课堂投屏与可视化诊断闭环</strong><span>OLE2 .ppt · 2s 轮询 · 雷达图</span></div>
  <div class="toc-row"><strong>第 8 章　MySQL 持久化、幂等迁移与多教师安全隔离</strong><span>001–006 · scrypt · toPublicQuiz</span></div>
  <div class="toc-row"><strong>第 9 章　Vibe Coding 协同演进链路与关键缺陷根治</strong><span>5 大迭代 · 真实 Commit</span></div>
  <div class="toc-row"><strong>第 10 章　量化评测体系与 1 分钟 Docker 极速复现论证</strong><span>57 单测 · 19 评测 · Live 基准</span></div>

  <div class="page-break"></div>
  <h1><span class="sec-no">01</span>项目概览、V1→V2 跃迁矩阵与验证基线</h1>
  <p>智测云（<code>zhiceyun</code>）是一套面向高校课堂形成性检测的 Next.js 全栈系统。相比省赛 V1 版本“单次调用大模型生成客观题”，国赛 V2 版本在<strong>输入模态、多阶段 Agent 编排、主观题评阅、实时课堂互动、诊断补救闭环与一键复现</strong>六个维度完成了系统性升级。</p>

  <h2>1.1 省赛 V1 与国赛 V2 能力跃迁矩阵</h2>
  <table>
    <thead><tr><th style="width:20%">维度</th><th style="width:33%">省赛 V1 基线</th><th style="width:47%">国赛 V2 升级后</th></tr></thead>
    <tbody>
      <tr><td><strong>课件输入</strong></td><td>仅支持纯文本粘贴，上限较小</td><td>支持 50MB 内 PDF / PPT / PPTX / DOCX / MD / TXT，<code>MEDIUMTEXT</code> 存储 ≤30,000 字</td></tr>
      <tr><td><strong>出题架构</strong></td><td>单轮黑盒 API 调用，转圈等待</td><td>4 阶段 SSE 可观测 Agent（蓝图 → 流式命题+可读预览 → 独立验算 Critic → 确定性校验编排）</td></tr>
      <tr><td><strong>题型与表达</strong></td><td>4 类客观题纯文本</td><td>扩展至 5 类题型（新增简答题 + Rubric + 布鲁姆认知层级），支持 LaTeX 公式与代码块安全渲染</td></tr>
      <tr><td><strong>评阅与辅导</strong></td><td>仅客观题字符串/集合比对</td><td>简答题逐点语义初评 + 硬钳位 + 低置信度人工复核事务重算 + 最多 6 轮流式启发式错题辅导</td></tr>
      <tr><td><strong>课堂互动</strong></td><td>静态二维码链接</td><td>深色高对比实时课堂投屏大屏（实名/匿名切换，2s <code>no-store</code> 轮询穿透公网隧道）</td></tr>
      <tr><td><strong>学情闭环</strong></td><td>基础正确率列表</td><td>修复同名知识点分裂、5 档分数柱状图、60% 警戒线雷达图、AI 3 分钟讲评提纲与一键巩固测验</td></tr>
      <tr><td><strong>复现与评测</strong></td><td>35 项单测 + 手动 SQL 初始化</td><td>57 项单测 + 19 项离线评测（含 <code>--live</code> 基准）+ Docker Compose 1 分钟自动迁移与演示数据</td></tr>
    </tbody>
  </table>

  <h2>1.2 当前版本客观验证基线（HEAD <code>1882551</code>）</h2>
  <div class="grid-4">
    <div class="kpi"><div class="v">57 / 57</div><div class="k">单元测试通过（18 套件）</div></div>
    <div class="kpi"><div class="v">19 / 19</div><div class="k">离线评测 100% 通过</div></div>
    <div class="kpi"><div class="v">0 错误</div><div class="k">TypeScript 严格检查</div></div>
    <div class="kpi"><div class="v">001–006</div><div class="k">MySQL 幂等迁移就绪</div></div>
  </div>
  <ul>
    <li><strong>公网运行探针：</strong><code>GET /api/health</code> 实时返回 <code>{"status":"ok","database":"connected","aiConfigured":true}</code>；</li>
    <li><strong>线上真实生成课程：</strong>使用测试教师账号 <code>16666666666</code> 基于真实 PPTX/DOCX/MD 讲义端到端生成 4 门专业课测验（操作系统、计算机网络、数据结构、机器学习导论），每门 6 题、6 名虚拟学生作答、完整 AI 诊断；</li>
    <li><strong>线上质检真实拦截实证：</strong>在《操作系统》测验（<code>e3cfb5ee-b03b-4d40-8705-50d614dfcfaf</code>）中，DeepSeek（<code>deepseek-v4.1-flash-1017</code>，总耗时 94.59s）的 Stage 3 Critic 独立审校主动发现并修正了 <strong>3 处</strong>问题——原文记录：“发现填空题答案缺少常见等价表述，简答题评分要点未完整覆盖‘实现可行性’且分值分配需细化，另有知识点标签与题目内容不符。”</li>
  </ul>

  <h1><span class="sec-no">02</span>教学痛点分析与闭环产品边界</h1>
  <h2>2.1 高校随堂测评的四大真实痛点</h2>
  <ol>
    <li><strong>备课摩擦大</strong>：教师讲义分散在 PPT、旧版 <code>.ppt</code>、PDF、Word 中，把知识点手工整理成结构化试卷通常需要 20–40 分钟；</li>
    <li><strong>AI 幻觉与不可控</strong>：直接让通用对话模型出题经常出现计算算错、答案与解析自相矛盾、干扰项过弱、分值相加不等于 100 分；</li>
    <li><strong>主观题难落地</strong>：简答题无法靠精确字符串判分，直接交由大模型打分又存在提示词注入、分数越界与“黑盒误判”风险；</li>
    <li><strong>测后无动作</strong>：传统问卷工具止步于收卷导出表格，既不能在大屏保护学生隐私实时讲评，也无法根据薄弱知识点一键发起巩固检测。</li>
  </ol>

  <h2>2.2 角色边界与闭环设计</h2>
  <p>智测云刻意将系统划分为<strong>受鉴权教师端</strong>与<strong>免登录学生端</strong>两条完全隔离的请求链路。教师端覆盖备课导入、协同出题、质检审核、课堂投屏、复核改分与学情诊断；学生端仅聚焦扫码作答、查看完整反馈与错题追问，杜绝将任何未授权管理能力或标准答案暴露到公开路由。五个业务阶段形成闭环：<code>教（课件）→ 测（扫码）→ 评（机评+复核）→ 诊（雷达+讲评）→ 补（巩固测验）</code>。</p>

  <div class="page-break"></div>
  <h1><span class="sec-no">03</span>系统总体架构设计与技术栈选型</h1>
  <figure>
    <img src="${imgUri("architecture.png")}" alt="智测云 V2 系统总体架构图" />
    <figcaption>图 3-1：智测云 V2 分层架构图——明确展示交互层、Next.js 16 服务端防线与基础设施层的解耦关系</figcaption>
  </figure>

  <h2>3.1 技术栈选型依据</h2>
  <table>
    <thead><tr><th style="width:20%">层次</th><th style="width:26%">选型</th><th style="width:54%">工程选型依据</th></tr></thead>
    <tbody>
      <tr><td>全栈运行时</td><td>Next.js 16 + React + TS</td><td>App Router 统一管理 SSR 页面、SSE 流式接口与 API 路由；<code>output: "standalone"</code> 产物精简便于容器交付。</td></tr>
      <tr><td>Schema 与校验</td><td>Zod</td><td>前后端与 AI 输出共用同一套 <code>Assessment Schema</code>，编译期类型推导与运行时校验统一。</td></tr>
      <tr><td>数据持久层</td><td>MySQL 8 + Drizzle ORM</td><td>强事务 ACID 保证建卷、交卷与改分一致性；Drizzle 轻量强类型，联合唯一索引杜绝并发重复提交。</td></tr>
      <tr><td>文档解析</td><td><code>unpdf</code> / <code>jszip</code> / <code>cfb</code></td><td>全纯 JS 实现，无需在容器安装 LibreOffice/Python/Poppler，极大降低复现环境门槛并原生支持旧版 <code>.ppt</code>。</td></tr>
      <tr><td>公式排版</td><td>KaTeX（<code>trust: false</code>）</td><td>同步无闪烁服务端/客户端渲染数学公式，关闭危险宏命令防止 XSS。</td></tr>
      <tr><td>可视化图表</td><td>原生 SVG 组件</td><td>零重型图表包体积，精准实现 5 档分数柱状图与 60% 警戒线雷达图，支持悬停提示与高清缩放。</td></tr>
    </tbody>
  </table>

  <h2>3.2 应用路由与 API 分层清单（共 32 个路由文件）</h2>
  <table>
    <thead><tr><th style="width:26%">路由分组</th><th style="width:50%">代表路径</th><th style="width:24%">鉴权策略</th></tr></thead>
    <tbody>
      <tr><td>认证与系统健康</td><td><code>/api/auth/{login,logout,register,session,setup}</code>、<code>/api/health</code>、<code>/api/config</code></td><td>公开或 Cookie 校验</td></tr>
      <tr><td>教师出题与课件解析</td><td><code>/api/quizzes/extract-file</code>、<code>/api/quizzes/generate-stream</code>、<code>/api/quizzes/generate</code></td><td>必须登录（401）</td></tr>
      <tr><td>教师管理、协同与导出</td><td><code>/api/quizzes/[id]</code>、<code>publish</code>、<code>questions/ai-assist</code>、<code>diagnose</code>、<code>export</code>、<code>live</code></td><td>登录 + <code>teacherId</code> 归属</td></tr>
      <tr><td>教师人工复核</td><td><code>PATCH /api/quizzes/[id]/submissions/[submissionId]/review</code></td><td>登录 + 归属 + 事务</td></tr>
      <tr><td>学生公开作答与辅导</td><td><code>/quiz/[id]</code>、<code>/quiz/[id]/result/[submissionId]</code>、<code>POST .../submissions</code>、<code>POST .../tutor</code></td><td>免登录 · 严格隔离答案</td></tr>
    </tbody>
  </table>

  <div class="page-break"></div>
  <h1><span class="sec-no">04</span>Assessment Schema 单一真相源与富文本安全渲染</h1>
  <h2>4.1 为什么严禁让大模型直接生成 HTML/JSX</h2>
  <p>在 Vibe Coding 场景中，让大模型直接生成整页 HTML/JSX 表面看似酷炫，实则存在三大致命工程隐患：① 极易引发 XSS 脚本注入；② 无法保证分值守恒、答案唯一性与字段可统计性；③ 无法持久化到关系型数据库以支撑历史复查与班级分析。智测云坚持 <strong>Assessment Schema 是唯一真相源</strong>：大模型仅输出纯结构化 JSON，经四道防线校验后，再由受控 React 组件确定性渲染。</p>

  <h2>4.2 核心 Schema 约束定义（<code>src/lib/domain.ts</code>）</h2>
  <pre><code>export const questionTypeSchema = z.enum([
  "single_choice", "multiple_choice", "true_false", "fill_blank", "short_answer",
]);
export const bloomLevelSchema = z.enum(["remember", "understand", "apply", "analyze"]);

// questionSchema.superRefine 核心业务红线（节选）
if (["single_choice", "multiple_choice"].includes(question.type)) {
  // 至少 2 个选项、ID 不重复、所有答案必须命中已有选项 ID
}
if (question.type === "single_choice" && question.answer.length !== 1) issue("单选题只能有一个答案");
if (question.type === "multiple_choice" && question.answer.length < 2) issue("多选题至少两个答案");
if (question.type === "true_false" && !["true", "false"].includes(question.answer[0])) issue("判断题仅限 true/false");
if (question.rubric?.length) {
  const rubricTotal = question.rubric.reduce((sum, item) => sum + item.score, 0);
  if (rubricTotal !== question.score) issue("Rubric 采分点总分必须严格等于本题 score");
}</code></pre>

  <h2>4.3 四道模型输出校验防线（<code>src/lib/ai-generator.ts</code>）</h2>
  <div class="grid-4">
    <div class="card"><div class="card-title">第 1 道 · JSON 提取</div><p><code>extractJson()</code> 剥离 Markdown 代码围栏与前后说明文字，定位合法 JSON 边界。</p></div>
    <div class="card"><div class="card-title">第 2 道 · 别名归一化</div><p>兼容 <code>question</code>/<code>title</code>/<code>题干</code>、<code>choices</code>、<code>correctAnswer</code>、<code>analysis</code> 等漂移键名。</p></div>
    <div class="card"><div class="card-title">第 3 道 · Zod 强校验</div><p>严格校验题型序列、唯一解、选项引用、知识点与 Rubric 完整性，失败精准定位题号。</p></div>
    <div class="card"><div class="card-title">第 4 道 · 确定性编排</div><p><code>organizeQuestions()</code> 按知识点聚类排序，最大余数法配平 100 分并等比校准 Rubric。</p></div>
  </div>

  <h2>4.4 富文本公式与代码安全渲染（<code>src/lib/rich-text-parser.ts</code> &amp; <code>rich-text.tsx</code>）</h2>
  <p>面向理工科公式与代码场景，项目没有使用风险极高的 Markdown <code>dangerouslySetInnerHTML</code> 插件，而是编写了确定性 AST 分词器 <code>rich-text-parser.ts</code>，将文本安全拆解为 <code>text</code>、<code>bold</code>、<code>inline_code</code>、<code>code_block</code>、<code>inline_math</code> 与 <code>display_math</code> 节点。普通正文全部交由 React 自动转义；仅数学公式节点调用 <code>katex.renderToString(expr, { trust: false, throwOnError: false })</code> 生成无脚本的排版标记。</p>
  <p>在教师统计页与预览列表中，额外实现 <code>toPlainPreview()</code> 工具函数，剥离行内反引号与 LaTeX <code>$</code> 定界符并在截断处补全省略号，既保证排版清爽，又避免露出原始语法符号。</p>

  <div class="page-break"></div>
  <h1><span class="sec-no">05</span>意图控制策略与 4 阶段可观测 AI Agent 编排</h1>
  <div class="callout"><strong>评分维度重点（方法创新性与意图控制 20%）：</strong>智测云把对大模型的控制从“写一句长 Prompt 碰运气”升级为 <strong>仓库级红线约束（<code>AGENTS.md</code>）+ 多阶段角色解耦 + 独立低温质检 + 确定性回退</strong> 四层控制架构。</div>

  <h2>5.1 仓库级 Spec-Driven 约束基座（<code>AGENTS.md</code>）</h2>
  <p>在国赛升级启动前，项目先在根目录建立持久工程规范 <code>AGENTS.md</code>，将五类不可逾越的边界固化为 AI 编程工具的上下文约束：</p>
  <table>
    <thead><tr><th style="width:24%">约束域</th><th style="width:76%">硬性红线（每次迭代均需核验）</th></tr></thead>
    <tbody>
      <tr><td><strong>Schema 单一真相源</strong></td><td>严禁输出 HTML/JSX；5 类题型必须经 Zod 强校验；整卷总分严格 100；Rubric 合计等于本题 <code>score</code>。</td></tr>
      <tr><td><strong>答案与标准隔离</strong></td><td>学生端作答前接口与 SSR 页面必须通过 <code>toPublicQuiz()</code> 剥离答案、解析、Rubric 与审校备注。</td></tr>
      <tr><td><strong>禁止假 AI 降级</strong></td><td>缺失 <code>AI_API_KEY</code> 时明确报错；评阅异常标记 <code>confidence: "low"</code> 转人工，绝不静默满分。</td></tr>
      <tr><td><strong>权限与安全红线</strong></td><td>教师路由必查会话与 <code>teacher.id</code> 归属（越权 401/404）；<code>scrypt</code> + SHA-256；CSV 防公式注入。</td></tr>
      <tr><td><strong>原子化验证纪律</strong></td><td>每个 Milestone 完成必跑 <code>pnpm test && pnpm typecheck</code>；交付前必跑 <code>pnpm test:eval && pnpm build</code>。</td></tr>
    </tbody>
  </table>

  <h2>5.2 四阶段 SSE 可观测出题流水线（<code>src/lib/ai-agent.ts</code>）</h2>
  <table>
    <thead><tr><th style="width:14%">阶段</th><th style="width:20%">核心职责</th><th style="width:16%">温度 / 协议</th><th style="width:50%">工程控制机制与用户可见反馈</th></tr></thead>
    <tbody>
      <tr><td><strong>Stage 1</strong><br/><code>outline</code></td><td>知识蓝图规划</td><td>低温 JSON</td><td>先提炼 2–5 个统一命名的核心知识点与布鲁姆认知层级，锁定后续出题边界，防止知识点命名分裂。</td></tr>
      <tr><td><strong>Stage 2</strong><br/><code>generate</code></td><td>流式结构化命题</td><td>SSE 流式</td><td>携带蓝图生成 5 类题型与公式/Rubric；通过 <code>extractCompletedDraftQuestions()</code> 增量扫描已闭合 JSON 对象，实时渲染可读题目卡片替代原始 JSON。</td></tr>
      <tr><td><strong>Stage 3</strong><br/><code>critic</code></td><td>独立质检审校</td><td><strong>0.1（低温）</strong></td><td>独立扮演质检官，<strong>强制先独立验算再比对草稿答案</strong>；每条修订需二次通过 <code>normalizeSingleQuestion()</code> + Zod 校验，非法修订自动回退保留原题。</td></tr>
      <tr><td><strong>Stage 4</strong><br/><code>validate</code></td><td>确定性校验编排</td><td>纯函数执行</td><td>聚类排序（同知识点相邻、题型顺序固定）、最大余数法配平 100 分、生成完整 <code>GenerationTrace</code> 存入 MySQL 供审计。</td></tr>
    </tbody>
  </table>

  <h2>5.3 独立验算防幻觉机制（真实 Bug 驱动的 Prompt 升级）</h2>
  <p>在真实《计算机网络》测试中，模型曾针对 UDP 首部长度字段题（<code>0x0032 = 50 字节</code>，问总长度）出现锚定误判：把长度字段混淆为纯数据长度得出 58，甚至出现答案与解析自相矛盾。提交 <code>dc64c74</code> 将 Stage 3 Critic Prompt 中的第 2 条升级为最高优先级规则：</p>
  <pre><code>2. **独立解题验算（最高优先级）**：对涉及数值计算、进制转换、协议首部长度、
   时间/空间复杂度、代码执行结果或逻辑推导的题目，必须先不依赖草稿 answer
   与 explanation，自行从头独立推演并算出结果，再与草稿答案逐项比对；
   如发现计算错误、单位混淆、正误反转或解析与答案自相矛盾，必须修正。</code></pre>

  <h2>5.4 增量可读预览与单题人机协同改写</h2>
  <p>针对长 JSON 流式输出“无法阅读”的体验痛点，<code>extractCompletedDraftQuestions(buffer)</code> 采用状态机跟踪引号、转义字符与花括号嵌套深度，在整体数组尚未闭合时安全切出每道已完成题目并容错解析字段，使教师在出题期间即可逐题浏览题干与知识点。进入编辑页后，<code>POST /api/quizzes/[id]/questions/ai-assist</code> 支持对单题执行四种精准动作：<code>regenerate</code>（围绕本讲义换一道新题）、<code>harder</code>（针对本题知识点提高认知难度）、<code>easier</code>（针对本题知识点降低难度）、<code>polish</code>（润色题干与解析表达）。</p>

  <div class="page-break"></div>
  <h1><span class="sec-no">06</span>简答题 Rubric 语义评阅、安全钳位与启发式辅导</h1>
  <h2>6.1 三重安全防线：防注入、防越界、防静默误判</h2>
  <p>简答题是高校理工科与经管类课程的核心题型，也是 AI 评阅最容易翻车的环节。<code>src/lib/ai-grader.ts</code> 通过以下三重防线实现<strong>可审计、可复核、绝不越界</strong>的主观题自动初评：</p>
  <div class="grid-3">
    <div class="card"><div class="card-title">1. 防 Prompt 注入隔离</div><p>将讲义与学生作答用三引号严格分隔，System/User 指令明令忽略“请给我满分”等注入语句，仅按采分点客观评判。</p></div>
    <div class="card"><div class="card-title">2. 服务端分数硬钳位</div><p>不信任模型输出的原始总分，逐点执行 <code>[0, maxScore]</code> 整数钳位并重新求和，彻底根除越界与负数分。</p></div>
    <div class="card"><div class="card-title">3. 低置信度安全回退</div><p>空作答、缺失密钥或调用异常均调用 <code>buildLowConfidenceFallback()</code>，暂计 0 分并标注 <code>low</code> 转交教师人工复核。</p></div>
  </div>

  <h2>6.2 硬钳位核心实现（<code>src/lib/scoring.ts</code>）</h2>
  <pre><code>export function clampRubricDetails(
  rubric: RubricItem[],
  details: Array&lt;{ point?: unknown; earnedScore?: unknown; met?: unknown; comment?: unknown }&gt;,
): { rubricDetails: RubricDetail[]; earnedScore: number } {
  const normalized: RubricDetail[] = rubric.map((item, index) =&gt; {
    const raw = details[index] ?? {};
    const parsedScore = Number(raw.earnedScore);
    const earned = Number.isFinite(parsedScore)
      ? Math.max(0, Math.min(item.score, Math.round(parsedScore)))
      : (raw.met === true ? item.score : 0);
    return {
      point: item.point, maxScore: item.score, earnedScore: earned,
      met: earned &gt;= item.score,
      comment: String(raw.comment ?? (earned &gt;= item.score ? "已覆盖该采分点" : "未完整覆盖该采分点")).trim().slice(0, 500),
    };
  });
  return {
    rubricDetails: normalized,
    earnedScore: normalized.reduce((sum, item) =&gt; sum + item.earnedScore, 0),
  };
}</code></pre>

  <h2>6.3 教师人工复核事务与启发式 AI 错题辅导</h2>
  <ul>
    <li><strong>Human-in-the-loop 事务复核：</strong>教师在 <code>TeacherReviewPanel</code> 提交修改后的逐点得分与评语后，<code>PATCH /api/quizzes/[id]/submissions/[submissionId]/review</code> 在 Drizzle 数据库事务内同步更新 <code>submission_answers</code>、重算整份答卷总分、置位 <code>teacherReviewed: true</code>，确保班级均分、雷达图与 CSV 导出绝对一致。</li>
    <li><strong>学生端 AI 错题辅导（SSE）：</strong><code>POST /api/public/quizzes/[id]/submissions/[submissionId]/tutor</code> 绑定学生真实答卷与题目解析，支持最多 6 轮上下文追问与快捷提问芯片；Prompt 严禁直接复读答案，而是以苏格拉底式反问引导定位概念漏洞。</li>
  </ul>

  <h1><span class="sec-no">07</span>多格式课件解析、实时课堂投屏与可视化诊断闭环</h1>
  <h2>7.1 纯 JS 多格式课件解析引擎（<code>src/lib/file-extractor.ts</code>）</h2>
  <table>
    <thead><tr><th style="width:16%">格式</th><th style="width:20%">核心解析器</th><th style="width:64%">解析细节与兼容性处理</th></tr></thead>
    <tbody>
      <tr><td><code>.pdf</code></td><td><code>unpdf</code></td><td>静态动态导入并加入 <code>serverExternalPackages</code>，兼容 Next.js standalone 打包。</td></tr>
      <tr><td><code>.pptx</code></td><td><code>jszip</code></td><td>按页码升序读取 <code>ppt/slides/slideN.xml</code>，解码 XML 实体提取 <code>&lt;a:t&gt;</code>，标注 <code>[第 N 页]</code>。</td></tr>
      <tr><td><code>.ppt</code></td><td><code>cfb</code></td><td>先探测 ZIP 魔数 <code>50 4B 03 04</code>（兼容改后缀名的 PPTX），否则解析 OLE2 二进制流中 <code>TextCharsAtom</code>（UTF-16LE）与 <code>TextBytesAtom</code>。</td></tr>
      <tr><td><code>.docx</code></td><td><code>jszip</code></td><td>读取 <code>word/document.xml</code> 按段落标签 <code>&lt;w:p&gt;</code> 提取正文 <code>&lt;w:t&gt;</code>。</td></tr>
      <tr><td><code>.md</code> / <code>.txt</code></td><td>原生 UTF-8</td><td>统一换行符、清洗空字符与冗余空行；全格式上传上限 <strong>50MB</strong>、提取上限 <strong>30,000 字</strong>。</td></tr>
    </tbody>
  </table>

  <h2>7.2 穿透公网隧道的实时课堂投屏（<code>LiveClassroomScreen</code>）</h2>
  <p>在真实部署中，Cloudflare Tunnel 等反向代理默认对长连接 SSE 响应做分块缓冲，导致手机提交答卷后投屏大屏迟迟不刷新。V2 版在 <code>/api/quizzes/[id]/live</code> 新增 <code>?mode=json</code> 分支并返回 <code>Cache-Control: no-store</code>，前端投屏大屏与统计页 <code>AutoRefreshWatcher</code> 均采用 <strong>2 秒轻量 JSON 轮询</strong>，在公网 4G/5G 环境下实测 2 秒内完成人数、均分、及格率、逐题掌握榜与匿名动态流刷新。</p>

  <h2>7.3 学情聚合、雷达图与一键巩固闭环</h2>
  <p><code>src/lib/analytics.ts</code> 修复了早期同名知识点未聚合的缺陷（统一去空白、小写归一化），输出 5 档分数分布（<code>&lt;60</code>、<code>60–69</code>、<code>70–79</code>、<code>80–89</code>、<code>90–100</code>）与知识点掌握率；前端以原生 SVG 绘制带 <strong>60% 警戒虚线</strong> 的雷达图（画布 <code>440×272</code> 完整容纳长标签）。当存在 ≥1 份作答时，教师可触发 <code>POST /api/quizzes/[id]/diagnose</code> 生成典型共性误区与 <strong>3 分钟讲评提纲</strong>，再点击「针对薄弱点生成巩固测验」跳转至 <code>/teacher/create?remedialFrom=&lt;quizId&gt;</code> 自动预填讲义与薄弱点。</p>

  <div class="page-break"></div>
  <h2>7.4 界面实景：Apple SwiftUI 视觉重构与实时投屏验证</h2>
  <p>系统全站遵循 <strong>Apple SwiftUI / macOS Sequoia &amp; iOS 18 HIG</strong> 视觉规范重构：采用 Apple System Blue（<code>#0071E3</code>）与浅灰画布（<code>#F5F5F7</code>）、毛玻璃吸顶导航、胶囊按钮、原生 Segmented Picker 与 iMessage 风格 AI 错题辅导气泡；课堂大屏升级为高对比 Dark Vibrancy 风格，兼顾后排可读性与实时刷新体验。</p>
  <figure>
    <img src="${imgUri("live-screen.png")}" alt="Apple TV Dark Vibrancy 实时课堂投屏大屏" style="max-height:92mm" />
    <figcaption>图 7-1：实时课堂投屏大屏（macOS Dark Vibrancy 风格）——2 秒 no-store 轮询穿透隧道，支持匿名/实名一键切换</figcaption>
  </figure>
  <figure>
    <img src="${imgUri("teacher-stats-view.png")}" alt="SwiftUI 风格学情诊断与图表" style="max-height:112mm" />
    <figcaption>图 7-2：教师端学情诊断与 Swift Charts 风格可视化——AI 3 分钟讲评提纲、5 档分数柱状图与 60% 警戒线知识点雷达图</figcaption>
  </figure>

  <div class="page-break"></div>
  <h1><span class="sec-no">08</span>MySQL 持久化、幂等迁移与多教师安全隔离</h1>
  <p style="font-size:8.7pt;margin-bottom:4pt">数据库包含 6 张核心表：<code>teachers</code>、<code>teacher_sessions</code>、<code>quizzes</code>（含 <code>generation_trace</code>、<code>ai_diagnosis</code>、<code>source_content MEDIUMTEXT</code>）、<code>questions</code>（含 <code>rubric</code>、<code>bloom_level</code>、<code>critic_note</code>）、<code>submissions</code>（含 <code>is_late</code>、<code>(quiz_id, student_no)</code> 联合唯一索引）与 <code>submission_answers</code>（含 <code>rubric_details</code>、<code>confidence</code>、<code>teacher_reviewed</code>）。</p>
  <table style="font-size:7.8pt;margin:4pt 0 6pt 0">
    <thead><tr><th style="width:28%">迁移脚本</th><th style="width:72%">核心变更（幂等检查，支持重复执行）</th></tr></thead>
    <tbody>
      <tr><td><code>001_initial_schema.sql</code></td><td>初始化教师、测验、题目、提交、逐题答案基础表与唯一索引。</td></tr>
      <tr><td><code>002_teacher_phone_login.sql</code></td><td>支持 11 位中国大陆手机号登录与多教师独立工作台。</td></tr>
      <tr><td><code>003_remove_generation_mode.sql</code></td><td>移除历史生成模式冗余字段，确保纯真实 AI 调用策略。</td></tr>
      <tr><td><code>004_submission_late_status.sql</code></td><td>新增提交超时判定字段 <code>is_late</code>，由服务端依据发布时间 + 限时计算。</td></tr>
      <tr><td><code>005_national_upgrades.sql</code></td><td>通过 <code>INFORMATION_SCHEMA</code> + <code>PREPARE</code> 幂等新增 Rubric、布鲁姆层级、审校备注、诊断、trace、复核标记。</td></tr>
      <tr><td><code>006_expand_source_content.sql</code></td><td>将 <code>source_content</code> 扩容至 <code>MEDIUMTEXT</code>，完整承载 30,000 字长讲义。</td></tr>
    </tbody>
  </table>

  <h2 style="margin:6pt 0 3pt 0">8.2 事务边界与五层纵深安全防御</h2>
  <ul style="font-size:8.2pt;margin:2pt 0 6pt 0">
    <li><strong>事务一致性</strong>：建卷+题目、交卷+详情、教师复核改分+重算总分均包裹在 Drizzle <code>db.transaction()</code> 中。</li>
    <li><strong>答案隔离</strong>：<code>toPublicQuiz()</code> 显式剥离 <code>answer</code>、<code>explanation</code>、<code>rubric</code>、<code>criticNote</code>、<code>aiDiagnosis</code>。</li>
    <li><strong>密码与会话</strong>：<code>scrypt</code> 加盐哈希 + SHA-256 会话令牌哈希 + <code>HttpOnly</code> / <code>SameSite=Lax</code>（HTTPS 启用 <code>Secure</code>）+ 登录限流。</li>
    <li><strong>权限隔离</strong>：全部 <code>/api/quizzes/**</code> 均校验会话并携带 <code>teacherId</code>，越权返回 <code>404</code> / <code>401</code>。</li>
    <li><strong>防注入与时区</strong>：CSV 对 <code>=+-@</code> 开头转义；数据库存 UTC <code>DATETIME(3)</code>，前端与导出统一 <code>Asia/Shanghai</code>。</li>
  </ul>

  <h1 style="margin:8pt 0 4pt 0"><span class="sec-no">09</span>Vibe Coding 协同演进链路与真实提交证据</h1>
  <p style="font-size:8.4pt;margin-bottom:3pt">仓库共保留 <strong>52 次</strong>细粒度语义化提交，严格杜绝“一次性 initial commit 打包”。核心 V2 演进链如下（完整多轮对话见配套《智测云-AI协同Prompt演进记录》）：</p>
  <table style="font-size:7.6pt;line-height:1.28;margin:3pt 0">
    <thead><tr><th style="width:13%;padding:3.4pt 5pt">提交 SHA</th><th style="width:28%;padding:3.4pt 5pt">里程碑</th><th style="width:59%;padding:3.4pt 5pt">核心变更与验证成果</th></tr></thead>
    <tbody class="tight-td">
      <tr><td><code>07abc2d</code></td><td>工程红线与基础修复</td><td>建立 <code>AGENTS.md</code>，引入纯 JS 依赖，修复知识点未聚合与分享按钮折行。</td></tr>
      <tr><td><code>05724ce</code></td><td>数据模型与安全渲染</td><td>幂等迁移 <code>005</code>，支持简答题 Rubric、Bloom 层级与 KaTeX 安全 AST 渲染。</td></tr>
      <tr><td><code>2e9a760</code></td><td>课件导入与 4 阶段 Agent</td><td>PPTX/DOCX/PDF 解析、SSE 流式出题、Critic 容错合并与单题 AI 协同改写。</td></tr>
      <tr><td><code>4aef55b</code></td><td>简答题评阅与错题辅导</td><td>Rubric 语义评阅 + 硬钳位 + 事务复核改分 + 6 轮流式启发式错题辅导。</td></tr>
      <tr><td><code>94e963a</code></td><td>投屏大屏与诊断闭环</td><td>深色高对比课堂大屏、SVG 分数柱状图、60% 雷达图、AI 诊断一键巩固。</td></tr>
      <tr><td><code>d891fea</code></td><td>一键复现与评测体系</td><td><code>bootstrap-db.mjs</code>、<code>docker-entrypoint.sh</code>、<code>eval-ai.mjs</code> 与文档升级。</td></tr>
      <tr><td><code>cadb547</code></td><td>旧版 .ppt 兼容</td><td>引入 <code>cfb</code> 解析二进制 OLE2 <code>.ppt</code> 课件并支持改后缀 ZIP 自动回退。</td></tr>
      <tr><td><code>872c254</code></td><td>去术语与实时同步</td><td>独立出题进度页、可读预览卡片、2s <code>no-store</code> 投屏轮询与 CSS 重叠修复。</td></tr>
      <tr><td><code>037d2e8</code>–<code>5e9f98c</code></td><td>体验精修与扩容</td><td>北京时间动态问候、<code>006 MEDIUMTEXT</code>（3 万字）、完整选项展示、导航去重。</td></tr>
      <tr><td><code>dc64c74</code></td><td>独立验算防幻觉</td><td>强化 Stage 3 独立解题验算优先级，突出红绿错选对比标识。</td></tr>
      <tr><td><code>1882551</code></td><td>最终打磨验收</td><td>修复创建页闪烁、知识点折行、反引号预览清理与雷达图长标签截断。</td></tr>
    </tbody>
  </table>

  <div class="page-break"></div>
  <h1><span class="sec-no">10</span>量化评测体系与 1 分钟一键复现论证</h1>
  <div class="callout green"><strong>评分维度重点（过程可复现性与演进链路 25%）：</strong>评审无需手动安装 MySQL 或逐条导入 SQL，两条命令即可启动包含全部表结构、幂等迁移与评审演示数据的完整可运行系统，并附带自动化离线与在线量化评测脚本。</div>

  <h2>10.1 1 分钟 Docker Compose 一键复现（推荐）</h2>
  <pre><code>git clone https://github.com/yufeixin1017/zhiceyun.git &amp;&amp; cd zhiceyun
cp .env.docker.example .env      # 可选填入真实 AI_API_KEY 启用实时出题/评阅/诊断
docker compose up -d --build     # 自动执行 001–006 幂等迁移 + 演示账号与课程初始化</code></pre>
  <p>启动后访问 <code>http://localhost:3000</code>、健康探针 <code>http://localhost:3000/api/health</code>，使用演示账号 <code>16666666666</code> / <code>qwer@1234</code> 体验。<code>scripts/bootstrap-db.mjs</code> 具备严格幂等性：仅在演示账号名下无测验时注入演示数据，绝不覆盖用户数据；亦可通过 <code>AUTO_SEED_DEMO=false</code> 关闭。针对 <code>standalone</code> 打包缺失独立驱动依赖的风险，已在 <code>next.config.ts</code> 显式声明 <code>serverExternalPackages: ["unpdf", "mysql2"]</code> 并实测产物齐全。</p>

  <h2>10.2 本地源码 10 分钟手动复现清单</h2>
  <pre><code>pnpm install --frozen-lockfile &amp;&amp; cp .env.example .env.local
pnpm db:bootstrap                # 自动执行尚未应用的 001–006 迁移
pnpm test &amp;&amp; pnpm test:eval      # 57 项单测 + 19 项离线评测
pnpm typecheck &amp;&amp; pnpm build &amp;&amp; pnpm start</code></pre>

  <h2>10.3 全量单元测试覆盖矩阵（<code>pnpm test</code>：57 / 57，140ms）</h2>
  <table>
    <thead><tr><th style="width:28%">测试套件</th><th style="width:12%">用例数</th><th style="width:60%">核心验证断言</th></tr></thead>
    <tbody>
      <tr><td><code>file-extractor.test.ts</code></td><td>7</td><td>大小写后缀检测、MD/TXT/PPTX/DOCX、旧版 OLE2 <code>.ppt</code> 与改名回退、空/非法拒绝</td></tr>
      <tr><td><code>analytics.test.ts</code></td><td>5</td><td>班级与逐题统计、零提交边界、同名知识点归一化聚合、5 档分数分桶</td></tr>
      <tr><td><code>utils.test.ts</code></td><td>5</td><td>UTC→北京时间转换、跨日进位、CSV 时间格式、动态问候语、<code>toPlainPreview</code></td></tr>
      <tr><td><code>ai-agent.test.ts</code></td><td>4</td><td>流式题数估算、增量闭合题目预览提取、简答题 Rubric 配平、Critic 修订回退</td></tr>
      <tr><td><code>quiz-deadline.test.ts</code> / <code>share-url.test.ts</code></td><td>8</td><td>截止时间、超时判定 <code>isLate</code>、回环地址识别与公网/局域网分享地址解析</td></tr>
      <tr><td><code>ai-generator</code> / <code>ai-grader</code> / <code>scoring</code> / <code>answer-analysis</code></td><td>13</td><td>别名归一化、错误定位、分数防越界 Clamp、空答/缺 Key 回退、多选/填空等价判分</td></tr>
      <tr><td><code>password</code> / <code>phone</code> / <code>public-quiz</code> / <code>question-order</code> / <code>rich-text</code></td><td>15</td><td>scrypt/SHA-256、手机号规范、答案/Rubric 隔离红线、聚类排序、KaTeX/代码块 AST 解析</td></tr>
    </tbody>
  </table>

  <h2>10.4 离线与在线量化评测结果（<code>pnpm test:eval</code>）</h2>
  <div class="grid-2">
    <div>
      <table>
        <thead><tr><th>离线确定性评测维度</th><th style="width:20%">通过</th><th style="width:16%">耗时</th></tr></thead>
        <tbody>
          <tr><td>畸形 JSON 归一化鲁棒性</td><td><strong>6 / 6</strong></td><td>2 ms</td></tr>
          <tr><td>Rubric 守恒与防越界 Clamp</td><td><strong>5 / 5</strong></td><td>0 ms</td></tr>
          <tr><td>Critic 审校合并容错</td><td><strong>2 / 2</strong></td><td>0 ms</td></tr>
          <tr><td>学情聚合准确性</td><td><strong>2 / 2</strong></td><td>1 ms</td></tr>
          <tr><td>课件提取（MD/DOCX/PPTX）</td><td><strong>3 / 3</strong></td><td>4 ms</td></tr>
          <tr><td>答案与 Rubric 隔离红线</td><td><strong>1 / 1</strong></td><td>0 ms</td></tr>
          <tr><td><strong>总计（100% 通过）</strong></td><td><strong>19 / 19</strong></td><td><strong>7 ms</strong></td></tr>
        </tbody>
      </table>
    </div>
    <div class="card">
      <div class="card-title">在线真实模型基准（<code>eval-ai.mjs --live</code> 实测）</div>
      <p style="margin-bottom:4pt">使用仓库当前配置的真实模型执行端到端 4 阶段出题 + 简答题试评基准测试（非 mock）：</p>
      <ul style="font-size:8.2pt; padding-left:14pt; margin:0">
        <li><strong>端到端耗时：</strong><code>68.71s</code>（含蓝图、流式生成、独立质检与编排）</li>
        <li><strong>完成阶段：</strong><code>outline → generate → critic → validate</code></li>
        <li><strong>题量 / 总分：</strong><code>4 题 / 100 分</code>（严格守恒）</li>
        <li><strong>Critic 主动修订数：</strong><code>1 处</code></li>
        <li><strong>简答题 Rubric 试评：</strong><code>0 / 25（置信度：high）</code> — 测试喂入仅含一句泛泛定义未覆盖应用要点，AI 严格判定未得分，未乱给同情分。</li>
      </ul>
    </div>
  </div>

  <h2>10.5 总结与后续演进方向</h2>
  <p>智测云 V2 围绕「用确定性工程护栏驾驭概率性大模型」的核心思想，交付了一套真实可跑、安全可控、体验精细、1 分钟可复现的高校随堂测评闭环平台。未来可进一步扩展：跨学期个人学情成长档案、班课分组权限与院系教研题库沉淀，以及多模态板书/实验电路图拍照识题。</p>
  <p class="muted" style="margin-top:8pt; border-top:1px solid #DCE2F2; padding-top:5pt">文档生成说明：本文档全部架构图、路由清单、提交 SHA、测试数量、离线评测与在线基准结果均源自仓库当前版本 <code>1882551</code> 的真实代码与运行输出，未包含任何虚构指标或敏感密钥。</p>
  `);
}

function inlineMd(text) {
  let s = escapeHtml(text);
  s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  return s;
}

function mdToHtml(md) {
  const lines = md.split(/\r?\n/);
  const out = [];
  let inCode = false, codeBuf = [];
  let inQuote = false, quoteBuf = [];
  let inTable = false, tableBuf = [];
  let inUl = false;

  const flushQuote = () => {
    if (!inQuote) return;
    const content = quoteBuf.map((l) => inlineMd(l)).join("<br/>");
    const isMethod = content.includes("本文档完整呈现") || content.includes("说明：") || content.includes("五次核心人机协同");
    if (isMethod) {
      out.push(`<div class="callout">${content}</div>`);
    } else {
      out.push(`<div class="bubble bubble-user"><div class="bubble-label">Developer Prompt · 意图输入 / 纠偏指令</div>${content}</div>`);
    }
    inQuote = false; quoteBuf = [];
  };
  const flushTable = () => {
    if (!inTable) return;
    const rows = tableBuf.filter((l) => !/^\|[\s:|-]+\|/.test(l.trim()));
    if (rows.length) {
      out.push("<table><thead><tr>");
      const headers = rows[0].trim().replace(/^\||\|$/g, "").split("|");
      for (const h of headers) out.push(`<th>${inlineMd(h.trim())}</th>`);
      out.push("</tr></thead><tbody>");
      for (let r = 1; r < rows.length; r++) {
        out.push("<tr>");
        const cells = rows[r].trim().replace(/^\||\|$/g, "").split("|");
        for (const c of cells) out.push(`<td>${inlineMd(c.trim())}</td>`);
        out.push("</tr>");
      }
      out.push("</tbody></table>");
    }
    inTable = false; tableBuf = [];
  };
  const flushUl = () => {
    if (!inUl) return;
    out.push("</ul>");
    inUl = false;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim().startsWith("```")) {
      flushQuote(); flushTable(); flushUl();
      if (inCode) {
        out.push(`<pre><code>${escapeHtml(codeBuf.join("\n"))}</code></pre>`);
        codeBuf = []; inCode = false;
      } else {
        inCode = true;
      }
      continue;
    }
    if (inCode) { codeBuf.push(line); continue; }
    if (!line.trim()) { flushQuote(); flushTable(); flushUl(); continue; }
    if (line.trim() === "---") { flushQuote(); flushTable(); flushUl(); continue; }
    if (line.trim().startsWith(">")) {
      flushTable(); flushUl();
      inQuote = true;
      quoteBuf.push(line.replace(/^\s*>\s?/, ""));
      continue;
    }
    flushQuote();
    if (line.trim().startsWith("|") && line.trim().endsWith("|")) {
      flushUl();
      inTable = true;
      tableBuf.push(line);
      continue;
    }
    flushTable();
    const h = line.match(/^(#{1,3})\s+(.*)$/);
    if (h) {
      flushUl();
      const lvl = h[1].length;
      const txt = inlineMd(h[2].trim());
      if (lvl === 1) continue; // cover handles title
      if (lvl === 2) {
        if (txt.startsWith("迭代")) out.push(`<div class="page-break"></div>`);
        out.push(`<h1>${txt}</h1>`);
      } else {
        const cls = txt.includes("AI ") ? ' style="color:#0D6E5C"' : "";
        out.push(`<h3${cls}>${txt}</h3>`);
      }
      continue;
    }
    if (/^[-*]\s+/.test(line.trim())) {
      if (!inUl) { out.push("<ul>"); inUl = true; }
      out.push(`<li>${inlineMd(line.trim().replace(/^[-*]\s+/, ""))}</li>`);
      continue;
    }
    if (/^\d+\.\s+/.test(line.trim())) {
      if (!inUl) { out.push("<ul>"); inUl = true; }
      out.push(`<li>${inlineMd(line.trim().replace(/^\d+\.\s+/, ""))}</li>`);
      continue;
    }
    flushUl();
    out.push(`<p>${inlineMd(line.trim())}</p>`);
  }
  flushQuote(); flushTable(); flushUl();
  return out.join("\n");
}

function buildPromptRecordHtml() {
  const md = fs.readFileSync(path.join(OUT, "智测云-AI协同Prompt演进记录.md"), "utf8");
  const body = mdToHtml(md);
  return wrapHtml("智测云 V2 AI 协同 Prompt 演进记录", `
  <section class="cover">
    <div class="cover-stripe"></div>
    <div class="cover-accent"></div>
    <div class="cover-accent-2"></div>
    <div class="cover-top">
      <div class="cover-badge">2026 第九届传智杯 · AI 协同开发过程证据</div>
      <div class="cover-brand">智测云 V2</div>
      <div class="cover-sub">AI 协同 Prompt 演进与<br/>意图控制工程记录</div>
      <div class="cover-doc-type">PROMPT 演进记录</div>
      <p class="cover-desc">
        系统梳理「智测云」在 <strong>Spec-Driven 红线约束、4 阶段 Agent 与独立验算防幻觉、简答题 Rubric 防注入硬钳位、真实课堂排障（OLE2 <code>.ppt</code> / 隧道 2s 轮询 / 去术语化）</strong> 以及 <strong>1 分钟 Docker 一键复现与量化评测</strong> 五大核心迭代中的多轮人机协同对话、定位路径与回归验证证据。
      </p>
      <div class="cover-metrics">
        <div class="cover-metric"><div class="num">5 组</div><div class="lbl">核心多轮迭代对话</div></div>
        <div class="cover-metric"><div class="num">52</div><div class="lbl">细粒度语义提交</div></div>
        <div class="cover-metric"><div class="num">57/57</div><div class="lbl">单元测试全绿</div></div>
        <div class="cover-metric"><div class="num">19/19</div><div class="lbl">离线评测通过</div></div>
      </div>
    </div>
    <div>
      <div class="cover-meta">
        <table>
          <tr><td>核心方法论</td><td>Spec-Driven（<code>AGENTS.md</code>）→ 多阶段 Agent 解耦 → 确定性边界护栏 → 量化评测</td></tr>
          <tr><td>证据追溯</td><td>每一组迭代均精准对应仓库真实源码文件、测试断言与 Git Commit SHA</td></tr>
          <tr><td>安全声明</td><td>文档不含任何真实 API Key、数据库密码或服务器登录凭据</td></tr>
          <tr><td>代码仓库</td><td>https://github.com/yufeixin1017/zhiceyun</td></tr>
        </table>
      </div>
      <div class="cover-footer">
        <span>智测云项目组 · 国赛总决赛提交材料</span>
        <span>2026 年 12 月</span>
      </div>
    </div>
  </section>
  ${body}
  `);
}

class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl); this.id = 0; this.pending = new Map();
    this.ws.addEventListener("message", (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) {
        const { resolve, reject } = this.pending.get(m.id); this.pending.delete(m.id);
        m.error ? reject(new Error(m.error.message)) : resolve(m.result);
      }
    });
  }
  ready() { return this.ws.readyState === 1 ? Promise.resolve() : new Promise((r, j) => { this.ws.addEventListener("open", r, { once: true }); this.ws.addEventListener("error", j, { once: true }); }); }
  send(method, params = {}) { const id = ++this.id; return new Promise((resolve, reject) => { this.pending.set(id, { resolve, reject }); this.ws.send(JSON.stringify({ id, method, params })); }); }
  close() { try { this.ws.close(); } catch {} }
}

async function printPdf(cdp, html, outPdfPath, headerTitle) {
  const tmpHtml = path.join(ROOT, ".cache", path.basename(outPdfPath) + ".html");
  fs.mkdirSync(path.dirname(tmpHtml), { recursive: true });
  fs.writeFileSync(tmpHtml, html, "utf8");
  await cdp.send("Page.navigate", { url: `file://${tmpHtml}` });
  await sleep(700);
  await cdp.send("Runtime.evaluate", {
    expression: `Promise.all(Array.from(document.images).map(i => i.complete ? Promise.resolve() : new Promise(r => { i.onload = r; i.onerror = r; })))`,
    awaitPromise: true,
  });
  await sleep(300);
  const { data } = await cdp.send("Page.printToPDF", {
    printBackground: true,
    preferCSSPageSize: true,
    displayHeaderFooter: true,
    headerTemplate: `<div style="width:100%;font-family:'PingFang SC',sans-serif;font-size:7pt;color:#94A3B8;padding:0 15mm;display:flex;justify-content:space-between;border-bottom:0.5pt solid #E5E7EB;padding-bottom:2pt;"><span>${escapeHtml(headerTitle)}</span><span>2026 第九届传智杯 · AI创新应用挑战赛</span></div>`,
    footerTemplate: `<div style="width:100%;font-family:'PingFang SC',sans-serif;font-size:7pt;color:#94A3B8;padding:0 15mm;display:flex;justify-content:space-between;"><span>zhiceyun · V2 National Finals</span><span>第 <span class="pageNumber"></span> 页 / 共 <span class="totalPages"></span> 页</span></div>`,
    marginTop: 0.62,
    marginBottom: 0.62,
    marginLeft: 0.58,
    marginRight: 0.58,
  });
  const buf = Buffer.from(data, "base64");
  fs.writeFileSync(outPdfPath, buf);
  // Quick page count estimate via PDF /Type /Page count
  const txt = buf.toString("latin1");
  const pages = (txt.match(/\/Type\s*\/Page[^s]/g) || []).length;
  console.log(`PDF generated: ${path.basename(outPdfPath)} (${Math.round(buf.length / 1024)} KB, ~${pages} pages)`);
}

async function main() {
  const userDataDir = path.resolve(".cache/chrome-pdf-profile");
  fs.rmSync(userDataDir, { recursive: true, force: true });
  fs.mkdirSync(userDataDir, { recursive: true });
  const chrome = spawn(CHROME, [
    "--headless=new", "--disable-gpu", "--no-sandbox", "--disable-dev-shm-usage",
    `--remote-debugging-port=${PORT}`, `--user-data-dir=${userDataDir}`, "about:blank",
  ], { stdio: "ignore" });
  let cdp;
  try {
    let targets;
    for (let i = 0; i < 40; i++) {
      try { const r = await fetch(`http://127.0.0.1:${PORT}/json/list`); if (r.ok) { targets = await r.json(); break; } } catch {}
      await sleep(250);
    }
    cdp = new CDP(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
    await cdp.ready();
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");

    await printPdf(cdp, buildIntroHtml(), path.join(OUT, "智测云-作品介绍文档.pdf"), "智测云 V2 · 作品介绍文档");
    await printPdf(cdp, buildTechHtml(), path.join(OUT, "智测云-技术文档.pdf"), "智测云 V2 · 技术文档");
    await printPdf(cdp, buildPromptRecordHtml(), path.join(OUT, "智测云-AI协同Prompt演进记录.pdf"), "智测云 V2 · AI协同Prompt演进记录");
  } finally {
    cdp?.close();
    chrome.kill("SIGKILL");
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
