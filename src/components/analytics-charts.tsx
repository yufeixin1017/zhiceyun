"use client";

import { useState } from "react";
import type { KnowledgePointStat, ScoreBucket } from "@/lib/analytics";

export function ScoreDistributionChart({
  buckets,
  total,
}: {
  buckets: ScoreBucket[];
  total: number;
}) {
  const [hovered, setHovered] = useState<ScoreBucket["key"] | null>(null);
  const maxCount = Math.max(1, ...buckets.map((b) => b.count));

  if (total === 0) {
    return <p className="muted" style={{ fontSize: 13, padding: "18px 0" }}>暂无作答数据，学生提交后自动生成分数段分布图。</p>;
  }

  return (
    <div className="chart-wrap">
      <svg viewBox="0 0 420 185" className="svg-chart" role="img" aria-label="分数段分布柱状图">
        {/* Horizontal gridlines */}
        {[0, 0.5, 1].map((ratio) => {
          const y = 140 - ratio * 105;
          return (
            <g key={ratio}>
              <line x1="34" y1={y} x2="404" y2={y} stroke="#eaedf5" strokeDasharray={ratio === 0 ? undefined : "4 4"} />
              <text x="26" y={y + 4} textAnchor="end" fontSize="10" fill="#929bb0">
                {Math.round(maxCount * ratio)}
              </text>
            </g>
          );
        })}

        {/* Pass threshold divider between <60 and 60-69 */}
        <line x1="112" y1="24" x2="112" y2="144" stroke="#e69958" strokeDasharray="3 3" strokeWidth="1.2" />
        <text x="116" y="32" fontSize="9.5" fill="#c97a2f" fontWeight="600">及格线 60</text>

        {buckets.map((bucket, idx) => {
          const x = 48 + idx * 72;
          const barHeight = Math.max(bucket.count > 0 ? 8 : 2, (bucket.count / maxCount) * 105);
          const y = 140 - barHeight;
          const isPass = bucket.key !== "0-59";
          const active = hovered === bucket.key;
          const fill = isPass ? (active ? "#4647c7" : "#5b5ce2") : (active ? "#cf6f2b" : "#e69958");
          return (
            <g
              key={bucket.key}
              onMouseEnter={() => setHovered(bucket.key)}
              onMouseLeave={() => setHovered(null)}
              style={{ cursor: "pointer" }}
            >
              <rect x={x} y={y} width="46" height={barHeight} rx="7" fill={fill} />
              <text x={x + 23} y={y - 7} textAnchor="middle" fontSize="11" fontWeight="700" fill="#17233c">
                {bucket.count} 人
              </text>
              <text x={x + 23} y={160} textAnchor="middle" fontSize="11" fill="#68738a" fontWeight={active ? "700" : "500"}>
                {bucket.label}
              </text>
              <text x={x + 23} y={176} textAnchor="middle" fontSize="10" fill="#929bb0">
                {bucket.percent}%
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function KnowledgeRadarChart({
  stats,
  hasSubmissions,
}: {
  stats: KnowledgePointStat[];
  hasSubmissions: boolean;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  if (stats.length === 0) {
    return <p className="muted" style={{ fontSize: 13 }}>暂无知识点数据。</p>;
  }

  // 少于 3 个知识点时优雅降级为高质感横向掌握度进度条。
  if (stats.length < 3) {
    return (
      <div className="performance-list">
        {stats.map((kp) => (
          <div key={kp.knowledgePoint}>
            <div className="performance-row-top">
              <span>{kp.knowledgePoint} <small className="soft">（{kp.questionCount} 题）</small></span>
              <strong className={kp.isWeak ? "text-danger" : ""}>
                {hasSubmissions ? `${kp.masteryRate}% 掌握` : "暂无作答"}
              </strong>
            </div>
            <div className="progress-track">
              <div
                className="progress-fill"
                style={{
                  width: `${hasSubmissions ? kp.masteryRate : 0}%`,
                  background: kp.isWeak ? "#e69958" : undefined,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    );
  }

  const cx = 220;
  const cy = 136;
  const radius = 84;
  const count = stats.length;
  const angleStep = (Math.PI * 2) / count;

  const pointAt = (index: number, valueRatio: number) => {
    const angle = -Math.PI / 2 + index * angleStep;
    return {
      x: cx + Math.cos(angle) * radius * valueRatio,
      y: cy + Math.sin(angle) * radius * valueRatio,
    };
  };

  const polygonPoints = (ratio: number) =>
    stats.map((_, i) => {
      const p = pointAt(i, ratio);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    }).join(" ");

  const dataPolygon = stats
    .map((kp, i) => {
      const p = pointAt(i, hasSubmissions ? kp.masteryRate / 100 : 0);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(" ");

  const activeKp = activeIndex !== null ? stats[activeIndex] : null;

  return (
    <div className="chart-wrap">
      <svg viewBox="0 0 440 272" className="svg-chart" role="img" aria-label="知识点掌握度雷达图">
        {[0.25, 0.5, 0.75, 1].map((level) => (
          <polygon
            key={level}
            points={polygonPoints(level)}
            fill="none"
            stroke="#e4e8f2"
            strokeWidth="1"
          />
        ))}

        {/* 60% 薄弱警戒虚线环 */}
        <polygon
          points={polygonPoints(0.6)}
          fill="none"
          stroke="#e69958"
          strokeWidth="1.3"
          strokeDasharray="4 4"
        />

        {stats.map((kp, i) => {
          const outer = pointAt(i, 1);
          const labelPos = pointAt(i, 1.24);
          const shortLabel = kp.knowledgePoint.length > 11
            ? `${kp.knowledgePoint.slice(0, 11)}…`
            : kp.knowledgePoint;
          return (
            <g key={kp.knowledgePoint}>
              <line x1={cx} y1={cy} x2={outer.x} y2={outer.y} stroke="#eaedf5" />
              <text
                x={labelPos.x}
                y={labelPos.y + 4}
                textAnchor={labelPos.x < cx - 8 ? "end" : labelPos.x > cx + 8 ? "start" : "middle"}
                fontSize="10.5"
                fill={kp.isWeak ? "#c96d28" : "#44516d"}
                fontWeight={activeIndex === i || kp.isWeak ? "700" : "500"}
                style={{ cursor: "pointer" }}
                onMouseEnter={() => setActiveIndex(i)}
                onMouseLeave={() => setActiveIndex(null)}
              >
                {shortLabel}
              </text>
            </g>
          );
        })}

        {hasSubmissions && (
          <>
            <polygon
              points={dataPolygon}
              fill="rgba(91, 92, 226, 0.22)"
              stroke="#5b5ce2"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            {stats.map((kp, i) => {
              const p = pointAt(i, kp.masteryRate / 100);
              return (
                <circle
                  key={kp.knowledgePoint}
                  cx={p.x}
                  cy={p.y}
                  r={activeIndex === i ? 6 : 4.2}
                  fill={kp.isWeak ? "#e69958" : "#5b5ce2"}
                  stroke="white"
                  strokeWidth="1.5"
                  style={{ cursor: "pointer" }}
                  onMouseEnter={() => setActiveIndex(i)}
                  onMouseLeave={() => setActiveIndex(null)}
                />
              );
            })}
          </>
        )}
      </svg>

      <div className="radar-caption">
        {activeKp ? (
          <span>
            <strong>{activeKp.knowledgePoint}</strong>（{activeKp.questionCount} 题）：掌握率{" "}
            <strong className={activeKp.isWeak ? "text-danger" : ""}>{hasSubmissions ? `${activeKp.masteryRate}%` : "—"}</strong>
            {activeKp.isWeak ? " · 建议重点讲评" : ""}
          </span>
        ) : (
          <span className="soft">橙色虚线为 60% 掌握警戒线，悬停节点查看详细掌握率</span>
        )}
      </div>
    </div>
  );
}
