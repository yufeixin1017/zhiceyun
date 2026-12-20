import { z, ZodError } from "zod";
import { isAiConfigured } from "@/lib/ai-generator";
import { streamStudentTutor } from "@/lib/ai-grader";
import { getQuiz, getSubmission } from "@/lib/store";

export const runtime = "nodejs";
export const maxDuration = 60;

const tutorRequestSchema = z.object({
  questionId: z.string().min(1),
  messages: z.array(z.object({
    role: z.enum(["user", "assistant"]),
    content: z.string().trim().min(1).max(1000),
  })).min(1).max(12),
});

// 简单的内存级追问限流，防止同一作答记录被恶意刷接口。
const rateBuckets = new Map<string, number[]>();
const WINDOW_MS = 60_000;
const MAX_CALLS_PER_WINDOW = 12;

function isRateLimited(key: string): boolean {
  const now = Date.now();
  const timestamps = (rateBuckets.get(key) ?? []).filter((ts) => now - ts < WINDOW_MS);
  if (timestamps.length >= MAX_CALLS_PER_WINDOW) {
    rateBuckets.set(key, timestamps);
    return true;
  }
  timestamps.push(now);
  rateBuckets.set(key, timestamps);
  return false;
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; submissionId: string }> },
) {
  if (!isAiConfigured()) {
    return new Response(JSON.stringify({ message: "服务端尚未配置大模型 API，暂无法使用 AI 导师" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { id, submissionId } = await params;
  if (isRateLimited(`${submissionId}`)) {
    return new Response(JSON.stringify({ message: "提问太频繁了，请稍后再试" }), {
      status: 429,
      headers: { "Content-Type": "application/json" },
    });
  }

  const [quiz, submission] = await Promise.all([getQuiz(id), getSubmission(id, submissionId)]);
  if (!quiz || !submission) {
    return new Response(JSON.stringify({ message: "未找到对应的测验成绩记录" }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  }

  let input;
  try {
    input = tutorRequestSchema.parse(await request.json());
  } catch (error) {
    const message = error instanceof ZodError ? "提问内容格式不正确或已超过 6 轮对话限制" : "请求体格式不正确";
    return new Response(JSON.stringify({ message }), {
      status: 422,
      headers: { "Content-Type": "application/json" },
    });
  }

  const question = quiz.questions.find((q) => q.id === input.questionId);
  if (!question) {
    return new Response(JSON.stringify({ message: "题目不存在" }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: unknown) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        } catch {
          // ignore closed stream
        }
      };
      try {
        await streamStudentTutor({
          courseName: quiz.courseName,
          sourceContent: quiz.sourceContent,
          question,
          studentAnswer: submission.answers[question.id] ?? [],
          detail: submission.answerDetails?.[question.id],
          history: input.messages,
          onToken: (delta) => send({ type: "token", delta }),
        });
        send({ type: "done" });
      } catch (error) {
        send({
          type: "error",
          message: error instanceof Error ? error.message : "AI 导师暂时不可用，请稍后重试",
        });
      } finally {
        try {
          controller.close();
        } catch {
          // ignore
        }
      }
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
