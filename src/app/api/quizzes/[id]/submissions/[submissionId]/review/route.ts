import { NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { getCurrentTeacher } from "@/lib/auth";
import { reviewSubmissionAnswer } from "@/lib/store";

export const runtime = "nodejs";

const reviewSchema = z.object({
  questionId: z.string().min(1),
  earnedScore: z.number().int().min(0).max(100),
  teacherComment: z.string().max(1000).optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; submissionId: string }> },
) {
  const teacher = await getCurrentTeacher();
  if (!teacher) return NextResponse.json({ message: "请先登录教师账号" }, { status: 401 });

  const { id, submissionId } = await params;
  try {
    const input = reviewSchema.parse(await request.json());
    const result = await reviewSubmissionAnswer({
      quizId: id,
      submissionId,
      teacherId: teacher.id,
      questionId: input.questionId,
      earnedScore: input.earnedScore,
      teacherComment: input.teacherComment,
    });
    if (!result) {
      return NextResponse.json({ message: "未找到对应的测验、学生提交或题目" }, { status: 404 });
    }
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json({ message: "复核分值格式不正确（必须为整数）" }, { status: 422 });
    }
    return NextResponse.json({ message: "保存复核结果失败，请稍后重试" }, { status: 500 });
  }
}
