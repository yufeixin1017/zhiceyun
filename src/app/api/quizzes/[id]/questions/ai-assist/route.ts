import { NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { assistQuestionWithAi } from "@/lib/ai-agent";
import { isAiConfigured } from "@/lib/ai-generator";
import { getCurrentTeacher } from "@/lib/auth";
import { questionSchema } from "@/lib/domain";
import { getTeacherQuiz } from "@/lib/store";

export const runtime = "nodejs";
export const maxDuration = 60;

const assistSchema = z.object({
  action: z.enum(["regenerate", "harder", "easier", "polish"]),
  question: questionSchema,
});

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getCurrentTeacher();
  if (!teacher) return NextResponse.json({ message: "请先登录教师账号" }, { status: 401 });
  if (!isAiConfigured()) return NextResponse.json({ message: "尚未配置大模型 API" }, { status: 400 });

  const { id } = await params;
  const quiz = await getTeacherQuiz(id, teacher.id);
  if (!quiz) return NextResponse.json({ message: "测验不存在" }, { status: 404 });
  if (quiz.status !== "draft") {
    return NextResponse.json({ message: "已发布的测验不能再修改题目" }, { status: 409 });
  }

  try {
    const input = assistSchema.parse(await request.json());
    const updatedQuestion = await assistQuestionWithAi(quiz, input.question, input.action);
    return NextResponse.json({ question: updatedQuestion });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json({ message: "题目参数或模型输出未通过校验，请重试" }, { status: 422 });
    }
    return NextResponse.json(
      { message: error instanceof Error ? error.message : "AI 协同处理失败，请重试" },
      { status: 500 },
    );
  }
}
