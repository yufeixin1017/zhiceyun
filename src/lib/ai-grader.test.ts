import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { gradeShortAnswer, normalizeShortAnswerGradeResponse } from "./ai-grader";
import type { Question } from "./domain";

const shortQuestion: Question = {
  id: "sq-1",
  type: "short_answer",
  stem: "请简述进程与线程的核心区别。",
  options: [],
  answer: ["进程是资源分配的基本单位，线程是 CPU 调度的基本单位；线程共享所属进程的地址空间。"],
  explanation: "从资源分配、调度与地址空间三个角度回答。",
  knowledgePoint: "进程与线程",
  score: 20,
  rubric: [
    { point: "说明进程是资源分配基本单位", score: 10 },
    { point: "说明线程是调度基本单位且共享地址空间", score: 10 },
  ],
};

describe("AI short-answer grader", () => {
  it("clamps over-awarded or negative AI scores strictly to rubric max scores", () => {
    const detail = normalizeShortAnswerGradeResponse(shortQuestion, {
      rubricDetails: [
        { earnedScore: 15, met: true, comment: "越界测试" },
        { earnedScore: -3, met: false, comment: "负分测试" },
      ],
      confidence: "high",
      aiFeedback: "只答出了进程定义。",
    });
    assert.equal(detail.earnedScore, 10);
    assert.equal(detail.isCorrect, false); // ceil(20 * 0.6) = 12
    assert.equal(detail.rubricDetails?.[0].earnedScore, 10);
    assert.equal(detail.rubricDetails?.[1].earnedScore, 0);
    assert.equal(detail.confidence, "high");
  });

  it("marks empty student answer as 0 with low confidence without calling AI", async () => {
    const detail = await gradeShortAnswer(shortQuestion, "   ", "讲义内容");
    assert.equal(detail.earnedScore, 0);
    assert.equal(detail.isCorrect, false);
    assert.equal(detail.confidence, "low");
    assert.equal(detail.aiFeedback?.includes("待复核"), true);
  });

  it("falls back safely to low confidence when AI_API_KEY is missing", async () => {
    const previous = process.env.AI_API_KEY;
    delete process.env.AI_API_KEY;
    try {
      const detail = await gradeShortAnswer(shortQuestion, "进程分配资源，线程负责调度。", "讲义内容");
      assert.equal(detail.earnedScore, 0);
      assert.equal(detail.confidence, "low");
      assert.equal(detail.teacherReviewed, false);
    } finally {
      if (previous !== undefined) process.env.AI_API_KEY = previous;
    }
  });
});
