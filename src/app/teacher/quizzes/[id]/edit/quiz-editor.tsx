"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronDown,
  CirclePlus,
  Eye,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import { BLOOM_LEVEL_LABELS, QUESTION_TYPE_LABELS } from "@/lib/domain";
import type { Question, QuestionType, Quiz } from "@/lib/domain";
import type { QuestionAssistAction } from "@/lib/ai-agent";
import { allocateScores, rebalanceRubric } from "@/lib/scoring";
import { RichText } from "@/components/rich-text";

function AutoResizeTextarea({
  id,
  className = "textarea",
  value,
  onChange,
  placeholder,
  minHeight = 76,
}: {
  id?: string;
  className?: string;
  value: string;
  onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) => void;
  placeholder?: string;
  minHeight?: number;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(minHeight, el.scrollHeight)}px`;
  }, [value, minHeight]);

  return (
    <textarea
      ref={ref}
      id={id}
      className={`${className} auto-resize-textarea`}
      style={{ minHeight, overflow: "hidden", resize: "none" }}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
    />
  );
}

function newQuestion(): Question {
  return {
    id: crypto.randomUUID(),
    type: "single_choice",
    stem: "",
    options: [
      { id: "A", text: "" }, { id: "B", text: "" }, { id: "C", text: "" }, { id: "D", text: "" },
    ],
    answer: ["A"],
    explanation: "暂无解析",
    knowledgePoint: "课堂重点",
    bloomLevel: "understand",
    score: 0,
  };
}

export function QuizEditor({ initialQuiz }: { initialQuiz: Quiz }) {
  const router = useRouter();
  const [quiz, setQuiz] = useState(initialQuiz);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [assistingId, setAssistingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const totalScore = useMemo(() => quiz.questions.reduce((sum, question) => sum + question.score, 0), [quiz.questions]);

  function updateQuestion(id: string, update: Partial<Question>) {
    setQuiz((current) => ({
      ...current,
      questions: current.questions.map((question) => (question.id === id ? { ...question, ...update } : question)),
    }));
  }

  function changeType(question: Question, type: QuestionType) {
    if (type === "true_false") updateQuestion(question.id, { type, options: [], answer: ["true"], rubric: undefined });
    else if (type === "fill_blank") updateQuestion(question.id, { type, options: [], answer: [""], rubric: undefined });
    else if (type === "short_answer") {
      updateQuestion(question.id, {
        type,
        options: [],
        answer: [question.answer[0] || "请填写参考答案要点"],
        rubric: rebalanceRubric([
          { point: "准确陈述核心概念或原理", score: 6 },
          { point: "结合场景分析或给出合理结论", score: 4 },
        ], Math.max(2, question.score || 10)),
      });
    } else if (["single_choice", "multiple_choice"].includes(question.type)) {
      updateQuestion(question.id, {
        type,
        rubric: undefined,
        answer: type === "single_choice" ? [question.answer[0] ?? "A"] : question.answer.length >= 2 ? question.answer : ["A", "B"],
      });
    } else {
      updateQuestion(question.id, {
        type,
        rubric: undefined,
        options: [{ id: "A", text: "" }, { id: "B", text: "" }, { id: "C", text: "" }, { id: "D", text: "" }],
        answer: type === "single_choice" ? ["A"] : ["A", "B"],
      });
    }
  }

  function applyScores(questions: Question[]) {
    const scores = allocateScores(questions.length);
    return questions.map((question, index) => {
      const targetScore = scores[index];
      return {
        ...question,
        score: targetScore,
        ...(question.rubric?.length ? { rubric: rebalanceRubric(question.rubric, targetScore) } : {}),
      };
    });
  }

  function addQuestion() {
    if (quiz.questions.length >= 10) { setError("随堂测验最多设置 10 道题"); return; }
    setQuiz({ ...quiz, questions: applyScores([...quiz.questions, newQuestion()]) });
  }

  function removeQuestion(id: string) {
    if (quiz.questions.length <= 1) { setError("一份测验至少保留一道题"); return; }
    setQuiz({ ...quiz, questions: applyScores(quiz.questions.filter((question) => question.id !== id)) });
  }

  async function runAiAssist(question: Question, action: QuestionAssistAction) {
    setError("");
    setMessage("");
    setAssistingId(question.id);
    try {
      const response = await fetch(`/api/quizzes/${quiz.id}/questions/ai-assist`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, question }),
      });
      const data = (await response.json()) as { question?: Question; message?: string };
      if (!response.ok || !data.question) throw new Error(data.message || "AI 调整失败");
      updateQuestion(question.id, data.question);
      setMessage(`已更新本题：${data.question.criticNote || "请审核后保存"}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "AI 调整失败");
    } finally {
      setAssistingId(null);
    }
  }

  async function save(): Promise<boolean> {
    setError(""); setMessage(""); setSaving(true);
    try {
      const response = await fetch(`/api/quizzes/${quiz.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: quiz.title, durationMinutes: quiz.durationMinutes, questions: quiz.questions }),
      });
      const data = (await response.json()) as { quiz?: Quiz; message?: string };
      if (!response.ok || !data.quiz) throw new Error(data.message || "保存失败");
      setQuiz(data.quiz); setMessage("修改已保存"); return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "保存失败"); return false;
    } finally { setSaving(false); }
  }

  async function publish() {
    setPublishing(true);
    const saved = await save();
    if (!saved) { setPublishing(false); return; }
    try {
      const response = await fetch(`/api/quizzes/${quiz.id}/publish`, { method: "POST" });
      const data = (await response.json()) as { quiz?: Quiz; message?: string };
      if (!response.ok || !data.quiz) throw new Error(data.message || "发布失败");
      router.push(`/teacher/quizzes/${quiz.id}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "发布失败");
      setPublishing(false);
    }
  }

  const trace = quiz.generationTrace;

  return (
    <div>
      {error && <div className="error-box" role="alert">{error}</div>}
      {message && <div className="success-box" role="status">{message}</div>}

      {trace && (
        <section className="card trace-banner">
          <div className="trace-banner-head">
            <span className="badge badge-ai"><ShieldCheck size={13} />AI 出题质检摘要</span>
            <span className="soft" style={{ fontSize: 12 }}>
              耗时 {(trace.durationMs / 1000).toFixed(1)} 秒 · 自动优化/提醒 {trace.criticRevisions.length} 处
            </span>
          </div>
          <p className="trace-summary">{trace.criticSummary}</p>
          <div className="agent-chip-row">
            {Object.entries(trace.bloomDistribution).map(([level, count]) => (
              <span className="badge badge-type" key={level}>
                {BLOOM_LEVEL_LABELS[level as keyof typeof BLOOM_LEVEL_LABELS] ?? level}：{count} 题
              </span>
            ))}
          </div>
        </section>
      )}

      <div className="card editor-toolbar">
        <div className="editor-toolbar-info"><strong>{quiz.questions.length} 道题 · 总分 {totalScore} 分</strong><br /><span>支持单题 AI 调整与公式/代码预览 · 发布后题目锁定</span></div>
        <div className="editor-toolbar-actions">
          <button className="btn btn-secondary" onClick={save} disabled={saving || publishing}>{saving ? <Loader2 size={16} className="spin" /> : <Save size={16} />}保存草稿</button>
          <button className="btn btn-primary" onClick={publish} disabled={saving || publishing || totalScore !== 100}>{publishing ? <Loader2 size={16} className="spin" /> : <Send size={16} />}确认并发布</button>
        </div>
      </div>

      <section className="card editor-meta">
        <div className="editor-meta-grid">
          <div className="field" style={{ margin: 0 }}><label htmlFor="quiz-title">测验标题</label><input id="quiz-title" className="input" value={quiz.title} onChange={(event) => setQuiz({ ...quiz, title: event.target.value })} maxLength={120} /></div>
          <div className="field" style={{ margin: 0 }}><label htmlFor="quiz-duration">答题限时（分钟）</label><input id="quiz-duration" className="input" type="number" min={1} max={120} value={quiz.durationMinutes} onChange={(event) => setQuiz({ ...quiz, durationMinutes: Number(event.target.value) })} /></div>
        </div>
      </section>

      <section aria-label="题目编辑列表">
        {quiz.questions.map((question, index) => (
          <QuestionEditor
            key={question.id}
            question={question}
            index={index}
            assisting={assistingId === question.id}
            onAssist={(action) => void runAiAssist(question, action)}
            onChange={(update) => updateQuestion(question.id, update)}
            onTypeChange={(type) => changeType(question, type)}
            onRemove={() => removeQuestion(question.id)}
          />
        ))}
      </section>
      <button className="add-question" type="button" onClick={addQuestion}><CirclePlus size={17} style={{ verticalAlign: "middle", marginRight: 7 }} />添加一道题（自动重新分配分值与评分要点）</button>
    </div>
  );
}

function QuestionEditor({
  question,
  index,
  assisting,
  onAssist,
  onChange,
  onTypeChange,
  onRemove,
}: {
  question: Question;
  index: number;
  assisting: boolean;
  onAssist: (action: QuestionAssistAction) => void;
  onChange: (update: Partial<Question>) => void;
  onTypeChange: (type: QuestionType) => void;
  onRemove: () => void;
}) {
  const [preview, setPreview] = useState(false);
  const isChoice = question.type === "single_choice" || question.type === "multiple_choice";
  const rubricSum = (question.rubric ?? []).reduce((sum, item) => sum + item.score, 0);

  function updateOption(optionId: string, text: string) {
    onChange({ options: question.options.map((option) => option.id === optionId ? { ...option, text } : option) });
  }

  function toggleAnswer(optionId: string) {
    if (question.type === "single_choice") onChange({ answer: [optionId] });
    else {
      const answer = question.answer.includes(optionId) ? question.answer.filter((id) => id !== optionId) : [...question.answer, optionId];
      onChange({ answer });
    }
  }

  function addOption() {
    const id = ["A", "B", "C", "D", "E", "F"].find((letter) => !question.options.some((option) => option.id === letter));
    if (id) onChange({ options: [...question.options, { id, text: "" }] });
  }

  function removeOption(optionId: string) {
    if (question.options.length <= 2) return;
    onChange({ options: question.options.filter((option) => option.id !== optionId), answer: question.answer.filter((id) => id !== optionId) });
  }

  function updateRubricItem(idx: number, patch: { point?: string; score?: number }) {
    const next = (question.rubric ?? []).map((item, i) => i === idx ? { ...item, ...patch } : item);
    onChange({ rubric: next });
  }

  return (
    <article className="card question-editor">
      <div className="question-editor-head">
        <span className="question-number">{index + 1}</span>
        <span className="badge badge-type">{QUESTION_TYPE_LABELS[question.type]}</span>
        {question.bloomLevel && <span className="badge badge-ai">{BLOOM_LEVEL_LABELS[question.bloomLevel]}</span>}
        <select className="select" aria-label="修改题型" value={question.type} onChange={(event) => onTypeChange(event.target.value as QuestionType)}>
          {Object.entries(QUESTION_TYPE_LABELS).map(([type, label]) => <option key={type} value={type}>{label}</option>)}
        </select>
        <ChevronDown size={14} style={{ marginLeft: -27, marginRight: 8, pointerEvents: "none", color: "#929bb0" }} />
        <input
          className="input score-input"
          aria-label="题目分值"
          type="number"
          min={1}
          max={100}
          value={question.score}
          onChange={(event) => {
            const nextScore = Number(event.target.value);
            onChange({
              score: nextScore,
              ...(question.rubric?.length && nextScore > 0 ? { rubric: rebalanceRubric(question.rubric, nextScore) } : {}),
            });
          }}
        />
        <span className="soft" style={{ fontSize: 12 }}>分</span>
        <button className="icon-btn" type="button" aria-label={`删除第 ${index + 1} 题`} onClick={onRemove}><Trash2 size={16} /></button>
      </div>

      <div className="ai-assist-bar">
        <div className="ai-assist-actions">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={assisting}
            onClick={() => onAssist("regenerate")}
            title="从讲义中换一个不同的考点或角度，重新出一道全新题目"
          >
            {assisting ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />}AI 换一题
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={assisting}
            onClick={() => onAssist("harder")}
            title="围绕本题当前知识点，提升辨析度与综合难度"
          >
            <TrendingUp size={13} />提高难度
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={assisting}
            onClick={() => onAssist("easier")}
            title="围绕本题当前知识点，调整为更侧重基础概念理解"
          >
            <TrendingDown size={13} />降低难度
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={assisting}
            onClick={() => onAssist("polish")}
            title="优化题干表述、干扰项、答案解析与评分要点"
          >
            <Sparkles size={13} />润色优化
          </button>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPreview((v) => !v)}>
          <Eye size={13} />{preview ? "返回编辑" : "预览公式/代码"}
        </button>
      </div>

      {question.criticNote && (
        <div className="critic-note-chip">
          <ShieldCheck size={13} />
          <span>{question.criticNote}</span>
        </div>
      )}

      <div className="question-editor-body">
        {preview ? (
          <div className="preview-box">
            <div className="soft" style={{ fontSize: 11.5, marginBottom: 8 }}>学生端显示效果预览</div>
            <div className="preview-stem-render">
              <RichText text={question.stem} />
            </div>
            {isChoice && (
              <div className="preview-options-stack">
                {question.options.map((opt) => (
                  <div className={`preview-option ${question.answer.includes(opt.id) ? "active" : ""}`} key={opt.id} style={{ margin: 0 }}>
                    <span className="preview-option-badge">{opt.id}</span>
                    <div className="preview-option-text"><RichText text={opt.text} inline /></div>
                    {question.answer.includes(opt.id) && <Check size={16} style={{ flex: "none", marginLeft: 8 }} />}
                  </div>
                ))}
              </div>
            )}
            <div className="preview-explanation-box">
              <strong>答案解析预览：</strong>
              <RichText text={question.explanation} />
            </div>
          </div>
        ) : (
          <div className="field">
            <label htmlFor={`stem-${question.id}`}>题干<small>支持公式 `$...$` 与代码块</small></label>
            <AutoResizeTextarea
              id={`stem-${question.id}`}
              minHeight={72}
              value={question.stem}
              onChange={(event) => onChange({ stem: event.target.value })}
              placeholder="输入题目内容"
            />
          </div>
        )}

        {isChoice && !preview && (
          <div className="field">
            <div className="field-label">选项与正确答案<small>{question.type === "single_choice" ? "选择一个正确答案" : "选择至少两个正确答案，全对得分"}</small></div>
            {question.options.map((option) => (
              <div className="option-edit-row" key={option.id}>
                <input type={question.type === "single_choice" ? "radio" : "checkbox"} checked={question.answer.includes(option.id)} onChange={() => toggleAnswer(option.id)} aria-label={`将选项 ${option.id} 设为答案`} />
                <span className="option-id">{option.id}</span>
                <input className="input" value={option.text} onChange={(event) => updateOption(option.id, event.target.value)} placeholder={`选项 ${option.id}`} />
                <button className="icon-btn" type="button" onClick={() => removeOption(option.id)} disabled={question.options.length <= 2} aria-label={`删除选项 ${option.id}`}><X size={15} /></button>
              </div>
            ))}
            <button className="btn btn-ghost btn-sm" type="button" onClick={addOption} disabled={question.options.length >= 6}><Plus size={14} />添加选项</button>
          </div>
        )}

        {question.type === "true_false" && (
          <div className="field">
            <div className="field-label">正确答案</div>
            <div className="segmented">
              <button type="button" className={question.answer[0] === "true" ? "active" : ""} onClick={() => onChange({ answer: ["true"] })}><Check size={13} style={{ verticalAlign: "middle", marginRight: 4 }} />正确</button>
              <button type="button" className={question.answer[0] === "false" ? "active" : ""} onClick={() => onChange({ answer: ["false"] })}><X size={13} style={{ verticalAlign: "middle", marginRight: 4 }} />错误</button>
            </div>
          </div>
        )}

        {question.type === "fill_blank" && (
          <div className="field">
            <div className="field-label">标准答案与可接受答案<small>忽略大小写、全半角和首尾空格</small></div>
            {question.answer.map((answer, answerIndex) => (
              <div className="answer-edit" key={answerIndex}>
                <input className="input" value={answer} onChange={(event) => onChange({ answer: question.answer.map((item, currentIndex) => currentIndex === answerIndex ? event.target.value : item) })} placeholder={answerIndex === 0 ? "标准答案" : "可接受的等价答案"} />
                <button className="icon-btn" type="button" aria-label="删除此答案" disabled={question.answer.length <= 1} onClick={() => onChange({ answer: question.answer.filter((_, currentIndex) => currentIndex !== answerIndex) })}><X size={15} /></button>
              </div>
            ))}
            <button className="btn btn-ghost btn-sm" type="button" onClick={() => onChange({ answer: [...question.answer, ""] })}><Plus size={14} />添加等价答案</button>
          </div>
        )}

        {question.type === "short_answer" && (
          <>
            <div className="field">
              <label htmlFor={`ref-${question.id}`}>参考答案（提交后由 AI 按评分要点初评）</label>
              <AutoResizeTextarea
                id={`ref-${question.id}`}
                minHeight={72}
                value={question.answer[0] ?? ""}
                onChange={(event) => onChange({ answer: [event.target.value] })}
                placeholder="填写精炼的标准参考答案"
              />
            </div>
            <div className="field">
              <div className="field-label">
                简答题评分要点（按点给分）
                <small className={rubricSum === question.score ? "" : "text-danger"}>
                  当前合计 {rubricSum} / {question.score} 分
                </small>
              </div>
              {(question.rubric ?? []).map((item, rubricIndex) => (
                <div className="rubric-edit-row" key={rubricIndex}>
                  <input
                    className="input"
                    value={item.point}
                    onChange={(event) => updateRubricItem(rubricIndex, { point: event.target.value })}
                    placeholder={`评分要点 ${rubricIndex + 1}`}
                  />
                  <input
                    className="input score-input"
                    type="number"
                    min={1}
                    max={100}
                    value={item.score}
                    onChange={(event) => updateRubricItem(rubricIndex, { score: Number(event.target.value) })}
                    aria-label="要点分值"
                  />
                  <span className="soft" style={{ fontSize: 12 }}>分</span>
                  <button
                    className="icon-btn"
                    type="button"
                    disabled={(question.rubric ?? []).length <= 1}
                    onClick={() => {
                      const next = (question.rubric ?? []).filter((_, i) => i !== rubricIndex);
                      onChange({ rubric: rebalanceRubric(next, question.score) });
                    }}
                    aria-label="删除评分要点"
                  ><X size={15} /></button>
                </div>
              ))}
              <button
                className="btn btn-ghost btn-sm"
                type="button"
                disabled={(question.rubric ?? []).length >= 5}
                onClick={() => {
                  const next = [...(question.rubric ?? []), { point: "新增评分要点说明", score: 1 }];
                  onChange({ rubric: rebalanceRubric(next, question.score) });
                }}
              ><Plus size={14} />添加评分要点（自动配平分值）</button>
            </div>
          </>
        )}

        <div className="question-detail-stack">
          <div className="field" style={{ margin: 0 }}>
            <label htmlFor={`kp-${question.id}`}>知识点</label>
            <input id={`kp-${question.id}`} className="input" value={question.knowledgePoint} onChange={(event) => onChange({ knowledgePoint: event.target.value })} />
          </div>
          <div className="field" style={{ margin: 0 }}>
            <label htmlFor={`explanation-${question.id}`}>答案解析<small>自动展开显示完整内容</small></label>
            <AutoResizeTextarea
              id={`explanation-${question.id}`}
              minHeight={68}
              value={question.explanation}
              onChange={(event) => onChange({ explanation: event.target.value })}
              placeholder="输入答案解析"
            />
          </div>
        </div>
      </div>
    </article>
  );
}
