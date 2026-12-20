"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowLeft,
  BarChart3,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  Radio,
  UsersRound,
} from "lucide-react";
import { Countdown } from "@/components/countdown";
import { formatDate } from "@/lib/utils";

export type LiveSnapshot = {
  count: number;
  averageScore: number;
  highestScore: number;
  passRate: number;
  deadline: string | null;
  recentSubmissions: Array<{
    id: string;
    studentName: string;
    studentNo: string;
    score: number;
    isLate: boolean;
    submittedAt: string;
  }>;
  questionStats: Array<{
    index: number;
    id: string;
    knowledgePoint: string;
    correctRate: number;
    averageScoreRate: number;
  }>;
  updatedAt: string;
};

function maskName(name: string, index: number): string {
  if (!name) return `学生${index + 1}`;
  return `${name.slice(0, 1)}${"*".repeat(Math.max(1, name.length - 1))}`;
}

export function LiveClassroomScreen({
  quizId,
  title,
  courseName,
  studentUrl,
  initialSnapshot,
}: {
  quizId: string;
  title: string;
  courseName: string;
  studentUrl: string;
  initialSnapshot: LiveSnapshot;
}) {
  const [snapshot, setSnapshot] = useState<LiveSnapshot>(initialSnapshot);
  const [connected, setConnected] = useState(false);
  const [anonymous, setAnonymous] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const source = new EventSource(`/api/quizzes/${quizId}/live`);
    source.onopen = () => setConnected(true);
    source.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as LiveSnapshot;
        setSnapshot(data);
        setConnected(true);
      } catch {
        // ignore ping/parse errors
      }
    };
    source.onerror = () => setConnected(false);
    return () => {
      source.close();
    };
  }, [quizId]);

  useEffect(() => {
    const handler = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", handler);
    return () => document.removeEventListener("fullscreenchange", handler);
  }, []);

  async function toggleFullscreen() {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen?.();
    } else {
      await document.exitFullscreen?.();
    }
  }

  return (
    <div className="live-screen">
      <header className="live-topbar">
        <div className="live-title-group">
          <span className={`live-pill ${connected ? "online" : ""}`}>
            <Radio size={14} />{connected ? "SSE 实时连线中" : "正在重连…"}
          </span>
          <span className="live-course">{courseName}</span>
          <h1>{title}</h1>
        </div>
        <div className="live-controls">
          <button type="button" className="live-btn" onClick={() => setAnonymous((v) => !v)}>
            {anonymous ? <Eye size={15} /> : <EyeOff size={15} />}
            {anonymous ? "切换实名" : "切换匿名"}
          </button>
          <button type="button" className="live-btn" onClick={() => void toggleFullscreen()}>
            {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            {isFullscreen ? "退出全屏" : "全屏投屏"}
          </button>
          <Link href={`/teacher/quizzes/${quizId}`} className="live-btn">
            <ArrowLeft size={15} />返回统计页
          </Link>
        </div>
      </header>

      <main className="live-grid">
        <section className="live-qr-panel">
          <div className="live-qr-frame">
            <QRCodeSVG value={studentUrl} size={270} level="M" marginSize={2} />
          </div>
          <h2>扫码立即作答</h2>
          <p className="live-url">{studentUrl}</p>
          {snapshot.deadline && (
            <div className="live-countdown-box">
              <Countdown deadline={snapshot.deadline} />
            </div>
          )}
        </section>

        <section className="live-stats-column">
          <div className="live-kpi-row">
            <div className="live-kpi-card">
              <span><UsersRound size={16} />已提交人数</span>
              <strong>{snapshot.count}<small>人</small></strong>
            </div>
            <div className="live-kpi-card accent">
              <span><BarChart3 size={16} />实时平均分</span>
              <strong>{snapshot.averageScore}<small>/ 100</small></strong>
            </div>
            <div className="live-kpi-card teal">
              <span>实时及格率</span>
              <strong>{snapshot.passRate}<small>%</small></strong>
            </div>
          </div>

          <div className="live-sub-grid">
            <div className="live-card">
              <h3>逐题实时掌握率</h3>
              <div className="live-bars">
                {snapshot.questionStats.map((qs) => (
                  <div className="live-bar-row" key={qs.id}>
                    <div className="live-bar-head">
                      <span>第 {qs.index} 题 · {qs.knowledgePoint}</span>
                      <strong>{snapshot.count ? `${qs.correctRate}%` : "—"}</strong>
                    </div>
                    <div className="live-bar-track">
                      <div
                        className="live-bar-fill"
                        style={{
                          width: `${snapshot.count ? qs.correctRate : 0}%`,
                          background: snapshot.count && qs.correctRate < 60
                            ? "linear-gradient(90deg, #f59e0b, #f97316)"
                            : "linear-gradient(90deg, #6366f1, #2dd4bf)",
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="live-card">
              <h3>最新提交动态</h3>
              {snapshot.recentSubmissions.length === 0 ? (
                <p className="live-empty">等待学生扫码提交第一份答卷…</p>
              ) : (
                <ul className="live-feed">
                  {snapshot.recentSubmissions.map((sub, idx) => (
                    <li key={sub.id}>
                      <div>
                        <strong>{anonymous ? maskName(sub.studentName, idx) : sub.studentName}</strong>
                        <small>{formatDate(sub.submittedAt)}{sub.isLate ? " · 超时" : ""}</small>
                      </div>
                      <span className="live-score-badge">{sub.score} 分</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
