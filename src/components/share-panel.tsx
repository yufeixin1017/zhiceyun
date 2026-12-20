"use client";

import Link from "next/link";
import { MonitorPlay, TriangleAlert } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";

export function SharePanel({ quizId, title, shareBaseUrl, needsPublicUrl }: {
  quizId: string;
  title: string;
  shareBaseUrl: string;
  needsPublicUrl: boolean;
}) {
  const url = `${shareBaseUrl}/quiz/${quizId}`;

  return (
    <section className="card share-panel share-panel-compact">
      <div>
        <h3>测验已发布，开启投屏让学生扫码作答</h3>
        <p>{title} · 点击下方按钮进入全屏大屏，学生手机扫码即可直接作答，无需注册或安装应用</p>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <Link className="btn btn-primary btn-lg" href={`/teacher/quizzes/${quizId}/live`}>
            <MonitorPlay size={18} />开启课堂投屏（大屏扫码）
          </Link>
        </div>
        {needsPublicUrl && (
          <p className="share-hint share-hint-warning">
            <TriangleAlert size={14} />手机无法访问 127.0.0.1。请让手机与电脑连接同一 Wi-Fi，或配置公网地址后重启服务。
          </p>
        )}
      </div>
      <div className="qr-box">
        <QRCodeSVG value={url} size={108} level="M" marginSize={0} />
        <div className="sr-only">学生作答二维码</div>
      </div>
    </section>
  );
}
