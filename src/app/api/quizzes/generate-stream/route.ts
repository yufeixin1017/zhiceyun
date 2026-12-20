import { randomUUID } from "node:crypto";
import { ZodError } from "zod";
import { runQuizGenerationAgent } from "@/lib/ai-agent";
import { isAiConfigured } from "@/lib/ai-generator";
import { getCurrentTeacher } from "@/lib/auth";
import { generateQuizRequestSchema, quizSchema } from "@/lib/domain";
import { createQuiz } from "@/lib/store";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(request: Request) {
  const teacher = await getCurrentTeacher();
  if (!teacher) {
    return new Response(JSON.stringify({ message: "请先登录教师账号" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }
  if (!isAiConfigured()) {
    return new Response(JSON.stringify({ message: "尚未配置大模型 API，请先配置 AI_API_KEY、AI_BASE_URL 和 AI_MODEL" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  let input;
  try {
    input = generateQuizRequestSchema.parse(await request.json());
  } catch (error) {
    const message = error instanceof ZodError
      ? error.issues[0]?.message ?? "参数校验失败"
      : "请求体格式不正确";
    return new Response(JSON.stringify({ message }), {
      status: 422,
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
          // 客户端提前断开连接时忽略写入错误
        }
      };

      try {
        const { questions, trace } = await runQuizGenerationAgent(input, (event) => send(event));
        const now = new Date().toISOString();
        const quiz = quizSchema.parse({
          id: randomUUID(),
          title: `${input.topic}随堂测验`,
          courseName: input.courseName,
          topic: input.topic,
          sourceContent: input.sourceContent,
          difficulty: input.difficulty,
          durationMinutes: input.durationMinutes,
          status: "draft",
          questions,
          createdAt: now,
          updatedAt: now,
          generationTrace: trace,
        });
        await createQuiz(quiz, teacher.id);
        send({ type: "complete", quiz, trace });
      } catch (error) {
        if (error instanceof ZodError) {
          const first = error.issues[0];
          const location = first?.path.length ? `（位置：${first.path.join(".")}）` : "";
          send({
            type: "error",
            message: `模型返回内容未通过校验${location}：${first?.message ?? "字段格式不正确"}。请重试或调整题型。`,
          });
        } else {
          send({
            type: "error",
            message: error instanceof Error ? error.message : "流式生成失败，请稍后重试",
          });
        }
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
