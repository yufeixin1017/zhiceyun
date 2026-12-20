import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { LiveClassroomScreen } from "@/components/live-classroom-screen";
import { getQuizAnalytics } from "@/lib/analytics";
import { requireTeacher } from "@/lib/auth";
import { getDeadline } from "@/lib/quiz-deadline";
import { buildShareBaseUrl, getLanAddresses } from "@/lib/share-url";
import { getTeacherQuiz, listSubmissions } from "@/lib/store";

export const metadata: Metadata = { title: "课堂实时投屏" };
export const dynamic = "force-dynamic";

export default async function LiveClassroomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const teacher = await requireTeacher(`/teacher/quizzes/${id}/live`);
  const quiz = await getTeacherQuiz(id, teacher.id);
  if (!quiz) notFound();

  const submissions = await listSubmissions(id);
  const analytics = getQuizAnalytics(quiz, submissions);
  const headerStore = await headers();
  const shareBaseUrl = buildShareBaseUrl({
    requestHost: headerStore.get("host") ?? "",
    forwardedProto: headerStore.get("x-forwarded-proto"),
    lanAddresses: getLanAddresses(),
  });
  const studentUrl = `${shareBaseUrl}/quiz/${quiz.id}`;

  return (
    <LiveClassroomScreen
      quizId={quiz.id}
      title={quiz.title}
      courseName={quiz.courseName}
      studentUrl={studentUrl}
      initialSnapshot={{
        count: analytics.count,
        averageScore: analytics.averageScore,
        highestScore: analytics.highestScore,
        passRate: analytics.passRate,
        deadline: getDeadline(quiz)?.toISOString() ?? null,
        recentSubmissions: submissions.slice(0, 8).map((s) => ({
          id: s.id,
          studentName: s.studentName,
          studentNo: s.studentNo ?? "",
          score: s.score,
          isLate: s.isLate,
          submittedAt: s.submittedAt,
        })),
        questionStats: analytics.questionStats.map((qs, idx) => ({
          index: idx + 1,
          id: qs.question.id,
          knowledgePoint: qs.question.knowledgePoint,
          correctRate: qs.correctRate,
          averageScoreRate: qs.averageScoreRate,
        })),
        updatedAt: new Date().toISOString(),
      }}
    />
  );
}
