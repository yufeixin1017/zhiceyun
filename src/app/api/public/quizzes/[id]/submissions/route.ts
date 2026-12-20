import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { gradeShortAnswer } from "@/lib/ai-grader";
import type { AnswerDetail } from "@/lib/domain";
import { submissionSchema, submitAnswersSchema } from "@/lib/domain";
import { gradeObjectiveQuestion } from "@/lib/scoring";
import { createSubmission, getQuiz } from "@/lib/store";
import { isLateSubmission } from "@/lib/quiz-deadline";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const quiz = await getQuiz(id);
  if (!quiz) return NextResponse.json({ message: "测验不存在" }, { status: 404 });
  if (quiz.status !== "published") {
    return NextResponse.json({ message: quiz.status === "closed" ? "本次测验已截止" : "本次测验尚未发布" }, { status: 409 });
  }

  try {
    const input = submitAnswersSchema.parse(await request.json());
    const answers = Object.fromEntries(
      quiz.questions.map((question) => [
        question.id,
        (input.answers[question.id] ?? []).slice(0, 10).map((answer) => answer.slice(0, 2000)),
      ]),
    );
    const unanswered = quiz.questions.filter((question) => {
      const answer = answers[question.id] ?? [];
      return answer.length === 0 || answer.every((item) => !item.trim());
    });
    if (unanswered.length) {
      return NextResponse.json({ message: `还有 ${unanswered.length} 道题未作答，请完成后提交` }, { status: 422 });
    }

    // 客观题确定性评分，简答题并发调用 AI Rubric 语义评阅。
    const detailEntries = await Promise.all(
      quiz.questions.map(async (question): Promise<[string, AnswerDetail]> => {
        const studentAnswer = answers[question.id] ?? [];
        if (question.type === "short_answer") {
          const graded = await gradeShortAnswer(question, studentAnswer[0] ?? "", quiz.sourceContent);
          return [question.id, graded];
        }
        const objective = gradeObjectiveQuestion(question, studentAnswer);
        return [
          question.id,
          {
            earnedScore: objective.earnedScore,
            isCorrect: objective.isCorrect,
          },
        ];
      }),
    );

    const answerDetails = Object.fromEntries(detailEntries);
    const score = detailEntries.reduce((sum, [, detail]) => sum + detail.earnedScore, 0);
    const correctCount = detailEntries.filter(([, detail]) => detail.isCorrect).length;
    const totalScore = quiz.questions.reduce((sum, question) => sum + question.score, 0);
    const submittedAt = new Date();

    const submission = submissionSchema.parse({
      id: randomUUID(),
      quizId: quiz.id,
      studentName: input.studentName,
      studentNo: input.studentNo || undefined,
      answers,
      answerDetails,
      score,
      correctCount,
      totalScore,
      submittedAt: submittedAt.toISOString(),
      isLate: isLateSubmission(quiz, submittedAt),
    });
    await createSubmission(submission);
    return NextResponse.json({ submission }, { status: 201 });
  } catch (error) {
    if (error instanceof ZodError) return NextResponse.json({ message: "作答信息格式不正确，请检查后重试" }, { status: 422 });
    if (error instanceof Error && error.message.includes("已经提交")) return NextResponse.json({ message: error.message }, { status: 409 });
    return NextResponse.json({ message: "提交失败，请稍后重试" }, { status: 500 });
  }
}
