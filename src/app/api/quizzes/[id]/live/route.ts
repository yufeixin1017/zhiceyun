import { getQuizAnalytics } from "@/lib/analytics";
import { getCurrentTeacher } from "@/lib/auth";
import { getDeadline } from "@/lib/quiz-deadline";
import { getTeacherQuiz, listSubmissions } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getCurrentTeacher();
  if (!teacher) return new Response("请先登录教师账号", { status: 401 });
  const { id } = await params;
  const quiz = await getTeacherQuiz(id, teacher.id);
  if (!quiz) return new Response("测验不存在", { status: 404 });

  const encoder = new TextEncoder();
  let timer: ReturnType<typeof setInterval> | null = null;
  let closed = false;

  const buildSnapshot = async () => {
    const submissions = await listSubmissions(id);
    const analytics = getQuizAnalytics(quiz, submissions);
    const latestTs = submissions[0]?.submittedAt ?? "";
    const fingerprint = `${submissions.length}:${latestTs}:${analytics.averageScore}`;
    return {
      fingerprint,
      payload: {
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
      },
    };
  };

  const stream = new ReadableStream({
    async start(controller) {
      let lastFingerprint = "";
      const sendSnapshot = async (force = false) => {
        if (closed) return;
        try {
          const snap = await buildSnapshot();
          if (force || snap.fingerprint !== lastFingerprint) {
            lastFingerprint = snap.fingerprint;
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(snap.payload)}\n\n`));
          } else {
            controller.enqueue(encoder.encode(`: ping\n\n`));
          }
        } catch {
          // 忽略偶发中断
        }
      };

      await sendSnapshot(true);
      timer = setInterval(() => {
        void sendSnapshot(false);
      }, 2000);

      request.signal.addEventListener("abort", () => {
        closed = true;
        if (timer) clearInterval(timer);
        try {
          controller.close();
        } catch {
          // ignore
        }
      });
    },
    cancel() {
      closed = true;
      if (timer) clearInterval(timer);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
