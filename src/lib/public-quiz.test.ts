import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Quiz } from "./domain";
import { toPublicQuiz } from "./public-quiz";
import { buildTestQuestions } from "./test-fixtures";

describe("public quiz", () => {
  it("never exposes answers, explanations, rubrics or critic notes to students before submission", () => {
    const now = new Date().toISOString();
    const questions = buildTestQuestions(6);
    questions[0] = {
      ...questions[0],
      type: "short_answer",
      options: [],
      answer: ["秘密参考答案"],
      rubric: [{ point: "秘密采分点", score: questions[0].score }],
      criticNote: "内部审校备注",
    };
    const quiz: Quiz = {
      id: "quiz-1",
      title: "测试随堂测验",
      courseName: "测试课程",
      topic: "测试主题",
      sourceContent: "足够长的测试课堂内容。",
      difficulty: "medium",
      durationMinutes: 10,
      status: "published",
      questions,
      createdAt: now,
      updatedAt: now,
      aiDiagnosis: {
        summary: "仅教师可见诊断",
        weakKnowledgePoints: [],
        misconceptions: [],
        teachingPlan: [],
        generatedAt: now,
        submissionCount: 0,
      },
    };
    const publicQuiz = toPublicQuiz(quiz);
    const serialized = JSON.stringify(publicQuiz);
    assert.equal("answer" in publicQuiz.questions[0], false);
    assert.equal("explanation" in publicQuiz.questions[0], false);
    assert.equal("rubric" in publicQuiz.questions[0], false);
    assert.equal("criticNote" in publicQuiz.questions[0], false);
    assert.equal("aiDiagnosis" in publicQuiz, false);
    assert.equal(serialized.includes("秘密参考答案"), false);
    assert.equal(serialized.includes("秘密采分点"), false);
    assert.equal(serialized.includes("内部审校备注"), false);
    assert.equal(serialized.includes("仅教师可见诊断"), false);
  });
});
