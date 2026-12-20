"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, Clock3, Loader2, RefreshCw, Sparkles, Target, ArrowRight } from "lucide-react";
import type { ClassDiagnosis } from "@/lib/domain";
import { formatDate } from "@/lib/utils";

export function AiDiagnosisPanel({
  quizId,
  initialDiagnosis,
  submissionCount,
}: {
  quizId: string;
  initialDiagnosis?: ClassDiagnosis;
  submissionCount: number;
}) {
  const [diagnosis, setDiagnosis] = useState<ClassDiagnosis | null>(initialDiagnosis ?? null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function generate() {
    setError("");
    setLoading(true);
    try {
      const response = await fetch(`/api/quizzes/${quizId}/diagnose`, { method: "POST" });
      const data = (await response.json()) as { diagnosis?: ClassDiagnosis; message?: string };
      if (!response.ok || !data.diagnosis) throw new Error(data.message || "生成诊断失败");
      setDiagnosis(data.diagnosis);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "生成诊断失败，请重试");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card panel diagnosis-panel" style={{ marginBottom: 20 }}>
      <div className="panel-header">
        <div>
          <h2><Sparkles size={18} style={{ verticalAlign: "middle", marginRight: 6, color: "var(--primary)" }} />AI 班级学情诊断与 3 分钟讲评提纲</h2>
          <p>
            {diagnosis
              ? `基于 ${diagnosis.submissionCount} 份提交分析 · 更新于 ${formatDate(diagnosis.generatedAt)}`
              : "自动识别高频错误干扰项、典型概念误区与课堂讲评重点"}
          </p>
        </div>
        <div className="diagnosis-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={loading || submissionCount === 0}
            onClick={() => void generate()}
          >
            {loading ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
            {diagnosis ? "刷新 AI 诊断" : "生成 AI 学情诊断"}
          </button>
          {submissionCount > 0 ? (
            <Link href={`/teacher/create?remedialFrom=${quizId}`} className="btn btn-primary btn-sm">
              <Target size={14} />针对薄弱点生成巩固测验<ArrowRight size={13} />
            </Link>
          ) : (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled
              title="至少有 1 位学生提交作答后才能定位薄弱知识点"
            >
              <Target size={14} />针对薄弱点生成巩固测验<ArrowRight size={13} />
            </button>
          )}
        </div>
      </div>

      {error && <div className="error-box" style={{ marginBottom: 12 }}>{error}</div>}

      {!diagnosis ? (
        <div className="diagnosis-empty">
          <p>{submissionCount > 0 ? "点击右上角「生成 AI 学情诊断」，立即提炼本节课共性误区与讲评方案。" : "待有学生提交作答后即可生成班级学情诊断报告。"}</p>
        </div>
      ) : (
        <div className="diagnosis-body">
          <div className="diagnosis-summary">{diagnosis.summary}</div>

          <div className="diagnosis-grid">
            <div className="diagnosis-col">
              <h3><AlertTriangle size={15} />典型共性误区</h3>
              {diagnosis.misconceptions.length === 0 ? (
                <p className="muted" style={{ fontSize: 13 }}>未检测到显著共性误区。</p>
              ) : (
                <div className="misconception-list">
                  {diagnosis.misconceptions.map((item, idx) => (
                    <div className="misconception-card" key={idx}>
                      <div className="misconception-head">
                        <strong>{item.topic}</strong>
                        <span className="badge badge-late">{item.affectedHint}</span>
                      </div>
                      <p>{item.detail}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="diagnosis-col">
              <h3><Clock3 size={15} />3 分钟讲评提纲</h3>
              <div className="teaching-plan-list">
                {diagnosis.teachingPlan.map((step, idx) => (
                  <div className="teaching-plan-step" key={idx}>
                    <span className="badge badge-ai">{step.minute}</span>
                    <p>{step.action}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
