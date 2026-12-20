import type { Metadata } from "next";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { CreateQuizForm } from "./create-quiz-form";
import { requireTeacher } from "@/lib/auth";
import { getQuizAnalytics } from "@/lib/analytics";
import { getTeacherQuiz, listSubmissions } from "@/lib/store";
import type { GenerateQuizRequest } from "@/lib/domain";

export const metadata: Metadata = { title: "创建随堂测验" };
export const dynamic = "force-dynamic";

export default async function CreateQuizPage({
  searchParams,
}: {
  searchParams: Promise<{ remedialFrom?: string }>;
}) {
  const teacher = await requireTeacher("/teacher/create");
  const { remedialFrom } = await searchParams;

  let initialPrefill: Partial<GenerateQuizRequest> | undefined;
  let remedialNotice: { sourceTitle: string; weakPoints: string[] } | undefined;

  if (remedialFrom) {
    const sourceQuiz = await getTeacherQuiz(remedialFrom, teacher.id);
    if (sourceQuiz) {
      const submissions = await listSubmissions(sourceQuiz.id);
      const analytics = getQuizAnalytics(sourceQuiz, submissions);
      const weakPoints = analytics.knowledgePointStats
        .filter((kp) => kp.isWeak)
        .map((kp) => kp.knowledgePoint);
      const targetPoints = weakPoints.length > 0
        ? weakPoints
        : analytics.knowledgePointStats
          .slice()
          .sort((a, b) => a.masteryRate - b.masteryRate)
          .slice(0, 2)
          .map((kp) => kp.knowledgePoint);

      const misconceptionText = sourceQuiz.aiDiagnosis?.misconceptions?.length
        ? `\n\n需要重点纠正的共性误区：\n${sourceQuiz.aiDiagnosis.misconceptions.map((m) => `- ${m.topic}：${m.detail}`).join("\n")}`
        : "";

      initialPrefill = {
        courseName: sourceQuiz.courseName,
        topic: `${sourceQuiz.topic}（薄弱点巩固）`,
        sourceContent: `【巩固目标】针对《${sourceQuiz.title}》中掌握度偏低的知识点进行强化练习：${targetPoints.join("、")}。${misconceptionText}\n\n【原课程讲义参考】\n${sourceQuiz.sourceContent.slice(0, 8000)}`,
        questionCount: Math.max(3, Math.min(6, targetPoints.length * 2 || 4)),
        questionTypes: ["single_choice", "multiple_choice", "short_answer"],
        difficulty: "medium",
        durationMinutes: 10,
      };
      remedialNotice = { sourceTitle: sourceQuiz.title, weakPoints: targetPoints };
    }
  }

  return (
    <>
      <AppHeader />
      <main className="page-container">
        <div className="breadcrumb"><Link href="/teacher">测验工作台</Link><ChevronRight size={13} /><span>创建测验</span></div>
        <div className="page-heading">
          <div>
            <h1>{remedialNotice ? "生成薄弱点巩固测验" : "创建一份随堂测验"}</h1>
            <p>{remedialNotice ? "已自动带入上一次测验的薄弱知识点与典型误区，形成「测 → 诊 → 练」闭环。" : "粘贴讲义或拖拽上传 PPT / PPTX / PDF / DOCX 课件，AI 将通过 4 阶段流式 Agent 完成命题与审校。"}</p>
          </div>
        </div>
        <CreateQuizForm initialPrefill={initialPrefill} remedialNotice={remedialNotice} />
      </main>
    </>
  );
}
