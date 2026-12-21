import {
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
              <Link href="/teacher" className="nav-cta">进入工作台</Link>
            </nav>
          </div>
        </header>
        <div className="container hero-main">
          <div className="hero-copy">
            <div className="eyebrow"><Sparkles size={14} />高校课堂随堂测验与学情分析</div>
            <h1>从讲义到反馈，<br /><span>一节课看见掌握。</span></h1>
            <p className="hero-description">上传 PPT、PDF 或 Word 课件，自动生成并校验随堂测验；支持公式与代码块、简答题按点评分、大屏扫码作答与薄弱点巩固。</p>
          </div>
          <div className="hero-visual" aria-label="测验预览示意图">
            <div className="preview-card">
              <div className="preview-top">
                <div><h3>《数据结构》随堂测</h3><p>栈、队列与复杂度分析 · 含简答题</p></div>
                <span className="badge badge-ai"><ShieldCheck size={12} />已质检</span>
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
              <div><strong>四步智能出题</strong><small>梳理 → 出题 → 质检 → 编排</small></div>
            </div>
          </div>
        </div>
        <div className="hero-foot" id="features">
          <div className="container">
            <div className="hero-proof"><MonitorPlay size={17} />课堂大屏扫码实时统计</div>
            <div className="hero-proof"><ClipboardCheck size={17} />简答题按点评分与教师复核</div>
            <div className="hero-proof"><Target size={17} />学情诊断与薄弱点巩固</div>
          </div>
        </div>
      </section>

      <section className="home-section" id="workflow">
        <div className="container">
          <div className="section-heading">
            <div className="mini-title">教学闭环</div>
            <h2>教 → 测 → 评 → 诊 → 补</h2>
            <p>从课件出题到课后巩固，完整覆盖随堂检测流程。</p>
          </div>
          <div className="steps-grid">
            <article className="step-card">
              <div className="step-number">01</div>
              <WandSparkles className="step-icon" size={24} />
              <h3>课件导入与智能出题</h3>
              <p>支持 PDF、PPT、PPTX、DOCX 与 Markdown 导入，实时展示知识点梳理、逐题编写与质检过程。</p>
            </article>
            <article className="step-card">
              <div className="step-number">02</div>
              <FileCheck2 className="step-icon" size={24} />
              <h3>大屏扫码与按点评分</h3>
              <p>课堂大屏实时更新提交人数与掌握率；客观题自动判分，简答题按评分要点初评并支持人工改分。</p>
            </article>
            <article className="step-card">
              <div className="step-number">03</div>
              <BarChart3 className="step-icon" size={24} />
              <h3>错题辅导与学情诊断</h3>
              <p>学生可追问错因；教师查看掌握度雷达图与讲评提纲，针对薄弱知识点发起巩固测验。</p>
            </article>
          </div>
        </div>
      </section>

      <section className="home-cta">
        <div className="container home-cta-inner">
          <div>
            <h2>上传课件，发起一场随堂测验</h2>
            <p>出题、扫码作答、自动评阅与学情汇总一站完成。</p>
          </div>
          <Link href="/teacher/create" className="btn btn-primary btn-lg">开始使用<CheckCircle2 size={18} /></Link>
        </div>
      </section>
      <footer className="home-footer">智测云 · 高校课堂随堂测验与学情分析平台</footer>
    </main>
  );
}
