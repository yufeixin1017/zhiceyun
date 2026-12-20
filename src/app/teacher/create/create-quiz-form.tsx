"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CheckSquare2,
  CircleDot,
  FileInput,
  FileUp,
  Info,
  ListChecks,
  Loader2,
  MessageSquareText,
  ShieldCheck,
  Sparkles,
  Target,
  UploadCloud,
  WandSparkles,
} from "lucide-react";
import { EMPTY_GENERATION_REQUEST } from "@/lib/quiz-form-defaults";
import { DIFFICULTY_LABELS, QUESTION_TYPE_LABELS } from "@/lib/domain";
import type { CriticRevision, GenerateQuizRequest, GenerationTrace, QuestionType, Quiz } from "@/lib/domain";
import type { AgentStageId, AgentStreamEvent } from "@/lib/ai-agent";

const TYPE_ICONS: Record<QuestionType, React.ReactNode> = {
  single_choice: <CircleDot size={20} />,
  multiple_choice: <CheckSquare2 size={20} />,
  true_false: <ListChecks size={20} />,
  fill_blank: <FileInput size={20} />,
  short_answer: <MessageSquareText size={20} />,
};

type StageState = {
  id: AgentStageId;
  title: string;
  desc: string;
  status: "idle" | "running" | "done";
  message: string;
};

const INITIAL_STAGES: StageState[] = [
  { id: "outline", title: "1. 知识图谱与布鲁姆规划", desc: "抽取核心知识点与认知层级", status: "idle", message: "等待启动" },
  { id: "generate", title: "2. 流式结构化命题", desc: "按 Assessment Schema 实时生成", status: "idle", message: "等待启动" },
  { id: "critic", title: "3. Critic 独立审校", desc: "核查事实一致性、干扰项与 Rubric", status: "idle", message: "等待启动" },
  { id: "validate", title: "4. 确定性校验与编排", desc: "聚类排序、100 分与采分点守恒", status: "idle", message: "等待启动" },
];

export function CreateQuizForm({
  initialPrefill,
  remedialNotice,
}: {
  initialPrefill?: Partial<GenerateQuizRequest>;
  remedialNotice?: { sourceTitle: string; weakPoints: string[] };
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState<GenerateQuizRequest>({
    ...EMPTY_GENERATION_REQUEST,
    ...initialPrefill,
  });
  const [aiConfigured, setAiConfigured] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [uploadMeta, setUploadMeta] = useState<{ fileName: string; charCount: number; sectionCount: number; truncated: boolean } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // SSE 流式 Agent 可视化状态
  const [showPipeline, setShowPipeline] = useState(false);
  const [stages, setStages] = useState<StageState[]>(INITIAL_STAGES);
  const [outlinePoints, setOutlinePoints] = useState<string[]>([]);
  const [streamStats, setStreamStats] = useState<{ chars: number; estimated: number; preview: string }>({ chars: 0, estimated: 0, preview: "" });
  const [criticReport, setCriticReport] = useState<{ summary: string; passed: boolean; revisions: CriticRevision[] } | null>(null);
  const [completedQuiz, setCompletedQuiz] = useState<{ quiz: Quiz; trace: GenerationTrace } | null>(null);

  useEffect(() => {
    fetch("/api/config").then((response) => response.json()).then((config: { aiConfigured: boolean }) => {
      setAiConfigured(config.aiConfigured);
    }).catch(() => setAiConfigured(false));
  }, []);

  const selectedTypes = useMemo(
    () => form.questionTypes.map((type) => QUESTION_TYPE_LABELS[type]).join("、"),
    [form.questionTypes],
  );

  function update<K extends keyof GenerateQuizRequest>(key: K, value: GenerateQuizRequest[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function toggleType(type: QuestionType) {
    const selected = form.questionTypes.includes(type);
    if (selected && form.questionTypes.length === 1) return;
    update("questionTypes", selected ? form.questionTypes.filter((item) => item !== type) : [...form.questionTypes, type]);
  }

  async function handleFileSelect(file: File | undefined) {
    if (!file) return;
    setError("");
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await fetch("/api/quizzes/extract-file", { method: "POST", body: formData });
      const data = (await response.json()) as {
        fileName?: string;
        charCount?: number;
        sectionCount?: number;
        truncated?: boolean;
        text?: string;
        message?: string;
      };
      if (!response.ok || !data.text) throw new Error(data.message || "课件解析失败");
      setUploadMeta({
        fileName: data.fileName || file.name,
        charCount: data.charCount || data.text.length,
        sectionCount: data.sectionCount || 1,
        truncated: Boolean(data.truncated),
      });
      setForm((current) => ({
        ...current,
        sourceContent: data.text!,
        topic: current.topic || file.name.replace(/\.[^.]+$/, "").slice(0, 60),
      }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "课件解析失败，请检查文件格式");
    } finally {
      setUploading(false);
    }
  }

  function applyAgentEvent(event: AgentStreamEvent) {
    if (event.type === "stage") {
      setStages((current) =>
        current.map((item) =>
          item.id === event.stage ? { ...item, status: event.status, message: event.message } : item,
        ),
      );
      if (event.stage === "outline" && event.data?.knowledgePoints && Array.isArray(event.data.knowledgePoints)) {
        setOutlinePoints(event.data.knowledgePoints.map(String));
      }
    } else if (event.type === "progress") {
      setStreamStats({
        chars: event.chars,
        estimated: event.estimatedQuestions,
        preview: event.preview,
      });
    } else if (event.type === "critic") {
      setCriticReport({
        summary: event.summary,
        passed: event.passed,
        revisions: event.revisions,
      });
    } else if (event.type === "complete") {
      setCompletedQuiz({ quiz: event.quiz, trace: event.trace });
      setLoading(false);
    } else if (event.type === "error") {
      setError(event.message);
      setLoading(false);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setLoading(true);
    setShowPipeline(true);
    setStages(INITIAL_STAGES);
    setOutlinePoints([]);
    setStreamStats({ chars: 0, estimated: 0, preview: "" });
    setCriticReport(null);
    setCompletedQuiz(null);

    try {
      const response = await fetch("/api/quizzes/generate-stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      if (!response.ok || !response.body) {
        const errData = (await response.json().catch(() => ({}))) as { message?: string };
        throw new Error(errData.message || `生成失败（HTTP ${response.status}）`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";
        for (const block of events) {
          const line = block.split("\n").find((item) => item.startsWith("data:"));
          if (!line) continue;
          try {
            const payload = JSON.parse(line.slice(5).trim()) as AgentStreamEvent;
            applyAgentEvent(payload);
          } catch {
            // 忽略异常分片
          }
        }
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "生成失败，请稍后重试");
      setLoading(false);
    }
  }

  return (
    <div>
      {remedialNotice && (
        <div className="remedial-banner">
          <Target size={18} />
          <div>
            <strong>薄弱点定向巩固模式</strong>：来源测验《{remedialNotice.sourceTitle}》，已聚焦知识点：
            {remedialNotice.weakPoints.map((kp) => (
              <span className="badge badge-late" style={{ marginLeft: 6 }} key={kp}>{kp}</span>
            ))}
          </div>
        </div>
      )}

      <form className="form-layout" onSubmit={submit}>
        <div className="card form-panel">
          {error && <div className="error-box" role="alert">{error}</div>}
          <section className="form-section">
            <h2 className="form-section-title"><span>1</span>这节课讲了什么？</h2>
            <div className="form-grid">
              <div className="field"><label htmlFor="course">课程名称</label><input id="course" className="input" value={form.courseName} onChange={(event) => update("courseName", event.target.value)} placeholder="请输入实际课程名称" required maxLength={100} /></div>
              <div className="field"><label htmlFor="topic">本节课主题</label><input id="topic" className="input" value={form.topic} onChange={(event) => update("topic", event.target.value)} placeholder="请输入本节课主题" required maxLength={200} /></div>
            </div>

            <div
              className={`upload-dropzone ${dragging ? "dragging" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                void handleFileSelect(e.dataTransfer.files?.[0]);
              }}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") fileInputRef.current?.click(); }}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.ppt,.pptx,.docx,.md,.markdown,.txt"
                className="sr-only"
                onChange={(e) => {
                  void handleFileSelect(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              {uploading ? (
                <div className="upload-content"><Loader2 size={22} className="spin" /><span>正在解析课件文本，请稍候…</span></div>
              ) : uploadMeta ? (
                <div className="upload-content success">
                  <FileUp size={20} />
                  <div>
                    <strong>已导入：{uploadMeta.fileName}</strong>
                    <small>提取 {uploadMeta.charCount} 字 · 约 {uploadMeta.sectionCount} 页/节{uploadMeta.truncated ? "（已自动截取前 12000 字）" : ""}，点击可重新上传</small>
                  </div>
                </div>
              ) : (
                <div className="upload-content">
                  <UploadCloud size={22} />
                  <div>
                    <strong>拖拽或点击上传教学课件</strong>
                    <small>支持 PDF / PPT / PPTX / DOCX / Markdown / TXT（最大 10MB），自动抽取讲义要点</small>
                  </div>
                </div>
              )}
            </div>

            <div className="field" style={{ marginTop: 14 }}>
              <label htmlFor="content">课堂内容或讲义要点<small>{form.sourceContent.length} / 12000</small></label>
              <textarea id="content" className="textarea" style={{ minHeight: 165 }} value={form.sourceContent} onChange={(event) => update("sourceContent", event.target.value)} placeholder="上传课件自动提取，或直接粘贴本节课的知识点、讲义摘要、代码示例与公式要点。" required minLength={10} maxLength={12000} />
              <p className="help-text">支持自动识别公式与代码上下文，生成的题干与解析可使用 LaTeX 与代码块渲染。</p>
            </div>
          </section>

          <section className="form-section">
            <h2 className="form-section-title"><span>2</span>希望怎样检测？</h2>
            <div className="field"><div className="field-label">选择题型<small>至少选择一种（简答题支持 AI Rubric 语义评阅）</small></div><div className="type-options type-options-5">
              {(Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]).map((type) => (
                <div className="type-option" key={type}>
                  <input id={`type-${type}`} type="checkbox" checked={form.questionTypes.includes(type)} onChange={() => toggleType(type)} />
                  <label htmlFor={`type-${type}`}>{TYPE_ICONS[type]}<span>{QUESTION_TYPE_LABELS[type]}</span></label>
                </div>
              ))}
            </div></div>
            <div className="form-grid">
              <div className="field"><label htmlFor="count">题目数量</label><select id="count" className="input" value={form.questionCount} onChange={(event) => update("questionCount", Number(event.target.value))}>{[3, 4, 5, 6, 7, 8, 9, 10].map((count) => <option key={count} value={count}>{count} 道题</option>)}</select></div>
              <div className="field"><label htmlFor="duration">答题限时</label><select id="duration" className="input" value={form.durationMinutes} onChange={(event) => update("durationMinutes", Number(event.target.value))}>{[5, 10, 15, 20, 30].map((minutes) => <option key={minutes} value={minutes}>{minutes} 分钟</option>)}</select></div>
            </div>
            <div className="field"><div className="field-label">测验难度</div><div className="segmented">{(Object.keys(DIFFICULTY_LABELS) as Array<keyof typeof DIFFICULTY_LABELS>).map((difficulty) => <button type="button" key={difficulty} className={form.difficulty === difficulty ? "active" : ""} onClick={() => update("difficulty", difficulty)}>{DIFFICULTY_LABELS[difficulty]}</button>)}</div></div>
          </section>
        </div>

        <aside className="form-side">
          <div className="card summary-card">
            <h3>本次测验</h3>
            <div className="summary-row"><span>题目数量</span><strong>{form.questionCount} 题 · 100 分</strong></div>
            <div className="summary-row"><span>答题限时</span><strong>{form.durationMinutes} 分钟</strong></div>
            <div className="summary-row"><span>难度</span><strong>{DIFFICULTY_LABELS[form.difficulty]}</strong></div>
            <div className="summary-row"><span>题型</span><strong>{selectedTypes}</strong></div>
            <div style={{ marginTop: 20 }}>
              <button className="btn btn-primary btn-lg btn-block" disabled={loading || !form.sourceContent.trim() || !aiConfigured} type="submit">
                {loading ? <Loader2 size={18} className="spin" /> : <WandSparkles size={18} />}
                {loading ? "Agent 协同出题中…" : "启动 AI 协同出题"}
              </button>
            </div>
            <p className="help-text" style={{ textAlign: "center" }}>流式展示规划 → 出题 → 审校 → 编排全过程</p>
          </div>
          <div className={`notice ${aiConfigured ? "" : "warning"}`}><Info size={16} /><div>{aiConfigured ? "已连接大模型。系统采用 4 阶段流式 Agent 管线，内建独立 Critic 审校与 Zod 强校验，失败明确报错，绝不静默替换。" : "尚未配置大模型 API，暂时无法生成测验。请在 .env.local 中配置 AI_API_KEY、AI_BASE_URL 和 AI_MODEL，并重新启动服务。"}</div></div>
          <div className="notice"><ShieldCheck size={16} /><div>简答题自动生成结构化 Rubric 采分点，学生提交后由 AI 逐点评分并标注置信度，教师可随时人工复核改分。</div></div>
          <div className="notice"><Sparkles size={16} /><div>教师审核是必要环节。发布前可逐题「AI 换一题 / 调难 / 润色」。</div></div>
        </aside>
      </form>

      {showPipeline && (
        <section className="card agent-pipeline-panel" aria-live="polite">
          <div className="panel-header">
            <div>
              <h2><Sparkles size={18} style={{ verticalAlign: "middle", marginRight: 6, color: "var(--primary)" }} />AI 多阶段协同出题工作流（SSE 实时流）</h2>
              <p>{completedQuiz ? `全部流程已完成，总耗时 ${(completedQuiz.trace.durationMs / 1000).toFixed(1)} 秒 · 模型：${completedQuiz.trace.model}` : loading ? "正在实时执行多智能体规划、流式生成与独立审校…" : "流程已终止，请查看上方提示"}</p>
            </div>
            {completedQuiz && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => router.push(`/teacher/quizzes/${completedQuiz.quiz.id}/edit?created=1`)}
              >
                进入审核编辑<ArrowRight size={16} />
              </button>
            )}
          </div>

          <div className="agent-stages-grid">
            {stages.map((stage) => (
              <div className={`agent-stage-card ${stage.status}`} key={stage.id}>
                <div className="agent-stage-head">
                  {stage.status === "done" ? <CheckCircle2 size={17} className="stage-icon-done" /> : stage.status === "running" ? <Loader2 size={17} className="spin stage-icon-run" /> : <span className="stage-dot" />}
                  <strong>{stage.title}</strong>
                </div>
                <p className="agent-stage-desc">{stage.desc}</p>
                <div className="agent-stage-msg">{stage.message}</div>
              </div>
            ))}
          </div>

          {outlinePoints.length > 0 && (
            <div className="agent-detail-box">
              <strong>抽取的核心知识点图谱：</strong>
              <div className="agent-chip-row">
                {outlinePoints.map((kp) => <span className="badge badge-ai" key={kp}>{kp}</span>)}
              </div>
            </div>
          )}

          {streamStats.chars > 0 && (
            <div className="agent-detail-box">
              <div className="agent-stream-header">
                <strong>流式 JSON 生成进度</strong>
                <span>已接收 {streamStats.chars} 字符 · 已识别约 {streamStats.estimated} / {form.questionCount} 题</span>
              </div>
              <div className="progress-track" style={{ marginTop: 8 }}>
                <div className="progress-fill" style={{ width: `${Math.min(100, Math.round((streamStats.estimated / Math.max(1, form.questionCount)) * 100))}%` }} />
              </div>
              {streamStats.preview && <pre className="agent-stream-preview">{streamStats.preview}</pre>}
            </div>
          )}

          {criticReport && (
            <div className="agent-detail-box critic-box">
              <div className="agent-stream-header">
                <strong><ShieldCheck size={15} style={{ verticalAlign: "middle", marginRight: 5 }} />Critic 独立审校报告</strong>
                <span className={`badge ${criticReport.revisions.length > 0 ? "badge-late" : "badge-published"}`}>
                  {criticReport.revisions.length > 0 ? `自动优化 / 标记 ${criticReport.revisions.length} 处` : "全部通过"}
                </span>
              </div>
              <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--muted)" }}>{criticReport.summary}</p>
              {criticReport.revisions.length > 0 && (
                <ul className="critic-revision-list">
                  {criticReport.revisions.map((rev, idx) => (
                    <li key={idx}>
                      <strong>第 {rev.questionIndex + 1} 题</strong>：{rev.issue} → <span>{rev.fixSummary}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
