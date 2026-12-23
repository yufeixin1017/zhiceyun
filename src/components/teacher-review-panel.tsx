"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, PenLine, ShieldAlert } from "lucide-react";
import { CONFIDENCE_LABELS } from "@/lib/domain";
import type { AnswerDetail } from "@/lib/domain";
import { RichText } from "./rich-text";

export function TeacherReviewPanel({
  quizId,
  submissionId,
  questionId,
  maxScore,
  detail,
}: {
  quizId: string;
  submissionId: string;
  questionId: string;
  maxScore: number;
  detail: AnswerDetail;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(detail.confidence === "low" && !detail.teacherReviewed);
  const [score, setScore] = useState(detail.earnedScore);
  const [comment, setComment] = useState(detail.teacherComment ?? "");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function save(targetScore: number) {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/quizzes/${quizId}/submissions/${submissionId}/review`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionId,
          earnedScore: targetScore,
          teacherComment: comment.trim() || undefined,
        }),
      });
      const data = (await response.json()) as { message?: string };
      if (!response.ok) throw new Error(data.message || "保存复核结果失败");
      setMessage("已保存复核分数并重算学生总分");
      setEditing(false);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "保存失败");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={`review-panel ${detail.confidence === "low" && !detail.teacherReviewed ? "needs-review" : ""}`}>
      <div className="review-panel-head">
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <strong style={{ fontSize: 13 }}>简答题 AI 评分与教师复核</strong>
          {detail.confidence && (
            <span className={`badge ${detail.confidence === "low" ? "badge-late" : detail.confidence === "high" ? "badge-published" : "badge-type"}`}>
              {detail.confidence === "low" && <ShieldAlert size={12} />}
              {CONFIDENCE_LABELS[detail.confidence]}
            </span>
          )}
          {detail.teacherReviewed && (
            <span className="badge badge-published"><CheckCircle2 size={12} />教师已复核</span>
          )}
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          {!detail.teacherReviewed && (
            <button type="button" className="btn btn-secondary btn-sm" disabled={saving} onClick={() => void save(detail.earnedScore)}>
              <CheckCircle2 size={13} />采纳 AI 评分
            </button>
          )}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing((v) => !v)}>
            <PenLine size={13} />{editing ? "收起改分" : "人工改分"}
          </button>
        </div>
      </div>

      {detail.rubricDetails && detail.rubricDetails.length > 0 && (
        <div className="rubric-detail-list">
          {detail.rubricDetails.map((item, idx) => (
            <div className={`rubric-detail-item ${item.met ? "met" : "missed"}`} key={idx}>
              <div>
                <strong><RichText text={item.point} inline /></strong>
                <p><RichText text={item.comment} inline /></p>
              </div>
              <span className="rubric-score-pill">{item.earnedScore} / {item.maxScore}</span>
            </div>
          ))}
        </div>
      )}

      {detail.aiFeedback && (
        <p className="review-feedback"><strong>AI 总评：</strong>{detail.aiFeedback}</p>
      )}
      {detail.teacherComment && !editing && (
        <p className="review-feedback teacher"><strong>教师评语：</strong>{detail.teacherComment}</p>
      )}

      {error && <div className="error-box" style={{ marginTop: 8, padding: "8px 12px", fontSize: 12 }}>{error}</div>}
      {message && <div className="success-box" style={{ marginTop: 8, padding: "8px 12px", fontSize: 12 }}>{message}</div>}

      {editing && (
        <div className="review-edit-form">
          <div className="field" style={{ margin: 0, width: 130 }}>
            <label>核定得分（0–{maxScore}）</label>
            <input
              type="number"
              className="input"
              min={0}
              max={maxScore}
              value={score}
              onChange={(e) => setScore(Math.max(0, Math.min(maxScore, Number(e.target.value) || 0)))}
            />
          </div>
          <div className="field" style={{ margin: 0, flex: 1 }}>
            <label>教师复核评语（学生成绩页可见，选填）</label>
            <input
              className="input"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="例如：概念理解准确，补充例子后予以加分"
              maxLength={1000}
            />
          </div>
          <button type="button" className="btn btn-primary btn-sm" disabled={saving} onClick={() => void save(score)}>
            {saving ? <Loader2 size={14} className="spin" /> : null}
            保存并重算总分
          </button>
        </div>
      )}
    </div>
  );
}
