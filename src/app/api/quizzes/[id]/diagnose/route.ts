import { NextResponse } from "next/server";
import { asRecord, extractJson, getAiConfig, isAiConfigured, pick } from "@/lib/ai-generator";
import { getQuizAnalytics } from "@/lib/analytics";
import { getQuestionAnalysis } from "@/lib/answer-analysis";
import { getCurrentTeacher } from "@/lib/auth";
import { classDiagnosisSchema } from "@/lib/domain";
import { getTeacherQuiz, listSubmissions, updateQuizDiagnosis } from "@/lib/store";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getCurrentTeacher();
  if (!teacher) return NextResponse.json({ message: "请先登录教师账号" }, { status: 401 });
  if (!isAiConfigured()) {
    return NextResponse.json({ message: "尚未配置 AI_API_KEY，无法生成 AI 学情诊断" }, { status: 400 });
  }

  const { id } = await params;
  const quiz = await getTeacherQuiz(id, teacher.id);
  if (!quiz) return NextResponse.json({ message: "测验不存在" }, { status: 404 });

  const submissions = await listSubmissions(id);
  if (submissions.length === 0) {
    return NextResponse.json({ message: "还没有学生提交作答，暂时无法生成班级学情诊断" }, { status: 422 });
  }

  const analytics = getQuizAnalytics(quiz, submissions);
  const questionSnapshots = quiz.questions.map((question, idx) => {
    const qAnalysis = getQuestionAnalysis(question, submissions);
    const wrongGroups = qAnalysis.answerGroups
      .filter((g) => !g.isCorrect)
      .slice(0, 2)
      .map((g) => ({ answer: g.label.slice(0, 80), count: g.count }));
    const sampleFeedbacks = submissions
      .map((s) => s.answerDetails?.[question.id]?.aiFeedback)
      .filter(Boolean)
      .slice(0, 2);
    return {
      no: idx + 1,
      type: question.type,
      knowledgePoint: question.knowledgePoint,
      stem: question.stem.slice(0, 120),
      correctRate: analytics.questionStats[idx].correctRate,
      topWrongPatterns: wrongGroups,
      sampleAiFeedbacks: sampleFeedbacks,
    };
  });

  const prompt = `你是高校教学数据分析专家，请根据以下真实随堂测验统计生成一份《3 分钟课堂讲评与学情诊断报告》。

课程：${quiz.courseName}
测验标题：${quiz.title}
参与人数：${analytics.count}
平均分：${analytics.averageScore} / 100
及格率：${analytics.passRate}%
分数段分布：${JSON.stringify(analytics.scoreBuckets)}
聚合知识点掌握度：${JSON.stringify(analytics.knowledgePointStats.map((k) => ({
  knowledgePoint: k.knowledgePoint,
  questionCount: k.questionCount,
  masteryRate: k.masteryRate,
  isWeak: k.isWeak,
})))}
逐题错因摘要：${JSON.stringify(questionSnapshots)}

请严格输出 JSON：
{
  "summary": "2-3 句话精准概括班级整体掌握水平与关键瓶颈",
  "weakKnowledgePoints": [
    {
      "knowledgePoint": "薄弱知识点名称",
      "masteryRate": 45,
      "reason": "结合错选干扰项或简答失分原因给出具体诊断"
    }
  ],
  "misconceptions": [
    {
      "topic": "高频误区标题",
      "detail": "学生混淆了什么概念，为什么容易出错",
      "affectedHint": "约 X 人受影响 / 集中在第 Y 题"
    }
  ],
  "teachingPlan": [
    { "minute": "第 1 分钟", "action": "具体讲评动作与互动提问" },
    { "minute": "第 2 分钟", "action": "拆解典型错题并对比易混概念" },
    { "minute": "第 3 分钟", "action": "总结要点并布置巩固练习" }
  ]
}`;

  try {
    const { apiKey, baseUrl, model } = getAiConfig();
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        temperature: 0.25,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: "你是高校教学数据分析专家，所有判断必须严格基于给定的真实班级统计数据。只输出 JSON。" },
          { role: "user", content: prompt },
        ],
      }),
      signal: AbortSignal.timeout(45000),
    });

    if (!response.ok) {
      return NextResponse.json({ message: `AI 诊断接口请求失败（HTTP ${response.status}）` }, { status: 500 });
    }
    const payload = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = payload.choices?.[0]?.message?.content;
    if (!content) {
      return NextResponse.json({ message: "大模型未返回诊断内容" }, { status: 500 });
    }

    const raw = asRecord(extractJson(content));
    const parsed = classDiagnosisSchema.parse({
      summary: String(pick(raw, ["summary"]) ?? "班级已完成随堂测验，请结合薄弱知识点进行针对性讲评。").slice(0, 1200),
      weakKnowledgePoints: Array.isArray(raw.weakKnowledgePoints)
        ? raw.weakKnowledgePoints.slice(0, 5).map((item) => {
          const rec = asRecord(item);
          return {
            knowledgePoint: String(rec.knowledgePoint ?? "").slice(0, 200),
            masteryRate: Math.max(0, Math.min(100, Math.round(Number(rec.masteryRate ?? 0) || 0))),
            reason: String(rec.reason ?? "").slice(0, 400),
          };
        }).filter((item) => item.knowledgePoint)
        : [],
      misconceptions: Array.isArray(raw.misconceptions)
        ? raw.misconceptions.slice(0, 4).map((item) => {
          const rec = asRecord(item);
          return {
            topic: String(rec.topic ?? "").slice(0, 200),
            detail: String(rec.detail ?? "").slice(0, 500),
            affectedHint: String(rec.affectedHint ?? "").slice(0, 200),
          };
        }).filter((item) => item.topic)
        : [],
      teachingPlan: Array.isArray(raw.teachingPlan)
        ? raw.teachingPlan.slice(0, 5).map((item) => {
          const rec = asRecord(item);
          return {
            minute: String(rec.minute ?? "讲评").slice(0, 40),
            action: String(rec.action ?? "").slice(0, 400),
          };
        }).filter((item) => item.action)
        : [],
      generatedAt: new Date().toISOString(),
      submissionCount: analytics.count,
    });

    await updateQuizDiagnosis(id, teacher.id, parsed);
    return NextResponse.json({ diagnosis: parsed });
  } catch (error) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : "生成 AI 学情诊断失败，请稍后重试" },
      { status: 500 },
    );
  }
}
