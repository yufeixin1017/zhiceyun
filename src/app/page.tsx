import {
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  MonitorPlay,
  ShieldCheck,
  Sparkles,
  Target,
  WandSparkles,
} from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/logo";

export default function HomePage() {
  return (
    <main>
      <section className="hero">
        <header className="site-header">
          <div className="container">
            <Logo />
            <nav className="site-nav">
              <a href="#workflow">教学闭环</a>
              <a href="#features">核心能力</a>
              <Link href="/teacher" className="nav-cta">进入工作台</Link>
            </nav>
          </div>
        </header>
        <div className="container hero-main">
          <div className="hero-copy">
            <div className="eyebrow"><Sparkles size={14} />V2 · 多阶段 Agent 驱动的高校智能测评闭环</div>
            <h1>从讲义到闭环，<br /><span>一节课看见掌握。</span></h1>
            <p className="hero-description">拖拽上传 PPTX / PDF 课件，4 阶段流式 Agent 完成规划、命题与独立 Critic 审校；支持公式代码块、简答题 Rubric 语义评阅、实时课堂投屏与薄弱点一键巩固。</p>
            <div className="hero-actions">
              <Link href="/teacher/create" className="btn btn-primary btn-lg">启动 AI 协同出题<ArrowRight size={18} /></Link>
              <Link href="/teacher" className="btn btn-secondary btn-lg">进入教师工作台</Link>
            </div>
            <div className="hero-note"><ShieldCheck size={14} />答案与 Rubric 采分点服务端绝对隔离，学生作答前不可见</div>
          </div>
          <div className="hero-visual" aria-label="测验预览示意图">
            <div className="preview-card">
              <div className="preview-top">
                <div><h3>《数据结构》随堂测</h3><p>栈、队列与复杂度分析 · 含简答 Rubric</p></div>
                <span className="badge badge-ai"><ShieldCheck size={12} />Critic 已审校</span>
              </div>
              <div className="preview-question">
                <span className="badge badge-type">应用 · 单选题 · 17 分</span>
                <h4>循环队列采用牺牲一个存储单元判满时，队满条件为？</h4>
                <div className="preview-option"><span>A</span>(rear + 1) == front</div>
                <div className="preview-option active"><span>B</span>(rear + 1) % maxSize == front<Check size={16} style={{ marginLeft: "auto" }} /></div>
                <div className="preview-option"><span>C</span>rear == front</div>
              </div>
            </div>
            <div className="floating-stat">
              <div className="stat-icon"><BarChart3 size={21} /></div>
              <div><strong>4 阶段 SSE</strong><small>规划 → 出题 → 审校 → 编排</small></div>
            </div>
          </div>
        </div>
        <div className="hero-foot" id="features">
          <div className="container">
            <div className="hero-proof"><MonitorPlay size={17} />SSE 实时课堂投屏大屏</div>
            <div className="hero-proof"><ClipboardCheck size={17} />简答题 Rubric AI 语义评分与复核</div>
            <div className="hero-proof"><Target size={17} />AI 诊断与薄弱点一键补救</div>
          </div>
        </div>
      </section>

      <section className="home-section" id="workflow">
        <div className="container">
          <div className="section-heading">
            <div className="mini-title">Closed-Loop Workflow</div>
            <h2>教 → 测 → 评 → 诊 → 补，完整教学闭环</h2>
            <p>不让大模型输出脆弱 HTML，坚持 Assessment Schema 单一真相源与 Human-in-the-loop 教学控制权。</p>
          </div>
          <div className="steps-grid">
            <article className="step-card">
              <div className="step-number">01</div>
              <WandSparkles className="step-icon" size={24} />
              <h3>课件导入与流式 Agent 出题</h3>
              <p>支持 PDF / PPTX / DOCX / MD 导入，实时流式可视化呈现知识图谱抽取、结构化命题与 Critic 独立审校。</p>
            </article>
            <article className="step-card">
              <div className="step-number">02</div>
              <FileCheck2 className="step-icon" size={24} />
              <h3>实时投屏与 Rubric 语义评阅</h3>
              <p>教室投影大屏实时跳动提交动态；客观题确定性判分，简答题按 Rubric 逐点语义评分并支持教师复核改分。</p>
            </article>
            <article className="step-card">
              <div className="step-number">03</div>
              <BarChart3 className="step-icon" size={24} />
              <h3>错题导师、雷达诊断与巩固</h3>
              <p>学生可向苏格拉底 AI 导师追问错题；教师查看雷达图与 3 分钟讲评提纲，一键针对薄弱点生成巩固测验。</p>
            </article>
          </div>
        </div>
      </section>

      <section className="home-cta">
        <div className="container home-cta-inner">
          <div><h2>让每一次随堂检测，都真正驱动下一分钟的讲解。</h2><p>上传一份真实课件，体验从流式多 Agent 命题到 AI 学情诊断的完整闭环。</p></div>
          <Link href="/teacher/create" className="btn btn-primary btn-lg">立即体验<CheckCircle2 size={18} /></Link>
        </div>
      </section>
      <footer className="home-footer">智测云 V2 · 面向高校课堂的 AI 随堂测评与学情诊断闭环平台</footer>
    </main>
  );
}
