import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getQuizAnalytics } from "./analytics";
import { buildTestQuestions, TEST_GENERATION_REQUEST } from "./test-fixtures";
import type { Quiz, Submission } from "./domain";

function fixture() {
  const now = new Date().toISOString();
  const questions = buildTestQuestions(3);
  const quiz: Quiz = {
    id: "quiz-1", title: "课堂测试", courseName: "课程", topic: "主题", sourceContent: "足够长的课堂测试内容",
    difficulty: "medium", durationMinutes: 10, status: "published", questions,
    createdAt: now, updatedAt: now,
  };
  const answers = Object.fromEntries(questions.map((question) => [question.id, question.answer]));
  const first: Submission = { id: "s1", quizId: quiz.id, studentName: "甲", answers, score: 100, correctCount: 3, totalScore: 100, submittedAt: now, isLate: false };
  const second: Submission = { ...first, id: "s2", studentName: "乙", answers: {}, score: 0, correctCount: 0 };
  return { quiz, submissions: [first, second] };
}

describe("quiz analytics", () => {
  it("calculates class and per-question statistics from real submissions", () => {
    const { quiz, submissions } = fixture();
    const analytics = getQuizAnalytics(quiz, submissions);
    assert.equal(analytics.count, 2);
    assert.equal(analytics.averageScore, 50);
    assert.equal(analytics.passRate, 50);
    assert.equal(analytics.questionStats[0].correctRate, 50);
  });

  it("handles a quiz with no submissions", () => {
    const { quiz } = fixture();
    const analytics = getQuizAnalytics(quiz, []);
    assert.equal(analytics.averageScore, 0);
    assert.equal(analytics.questionStats[0].correctRate, 0);
    assert.equal(analytics.knowledgePointStats.every((item) => item.isWeak === false), true);
  });

  it("aggregates duplicate knowledge points after normalization", () => {
    const now = new Date().toISOString();
    const [q1, q2, q3] = buildTestQuestions(3);
    const quiz: Quiz = {
      id: "quiz-kp", title: "知识点聚合测试", courseName: "数据结构", topic: "栈与队列",
      sourceContent: "足够长的课堂测试内容", difficulty: "medium", durationMinutes: 10,
      status: "published",
      questions: [
        { ...q1, knowledgePoint: "栈与队列的典型应用" },
        { ...q2, knowledgePoint: " 栈与队列的典型应用 " },
        { ...q3, knowledgePoint: "循环队列判空" },
      ],
      createdAt: now, updatedAt: now,
    };
    const sub1: Submission = {
      id: "s1", quizId: quiz.id, studentName: "甲",
      answers: { [q1.id]: ["true"], [q2.id]: ["true"], [q3.id]: ["false"] },
      score: 67, correctCount: 2, totalScore: 100, submittedAt: now, isLate: false,
    };
    const sub2: Submission = {
      id: "s2", quizId: quiz.id, studentName: "乙",
      answers: { [q1.id]: ["true"], [q2.id]: ["false"], [q3.id]: ["false"] },
      score: 34, correctCount: 1, totalScore: 100, submittedAt: now, isLate: false,
    };

    const analytics = getQuizAnalytics(quiz, [sub1, sub2]);
    assert.equal(analytics.knowledgePointStats.length, 2);
    assert.equal(analytics.knowledgePointStats[0].knowledgePoint, "栈与队列的典型应用");
    assert.equal(analytics.knowledgePointStats[0].questionCount, 2);
    assert.equal(analytics.knowledgePointStats[0].masteryRate, 75);
    assert.equal(analytics.knowledgePointStats[0].isWeak, false);
    assert.equal(analytics.knowledgePointStats[1].knowledgePoint, "循环队列判空");
    assert.equal(analytics.knowledgePointStats[1].masteryRate, 0);
    assert.equal(analytics.knowledgePointStats[1].isWeak, true);
  });

  it("groups submissions into five score distribution buckets", () => {
    const { quiz } = fixture();
    const now = new Date().toISOString();
    const scores = [45, 60, 75, 88, 95];
    const submissions: Submission[] = scores.map((score, index) => ({
      id: `s-${index}`, quizId: quiz.id, studentName: `学生${index}`,
      answers: {}, score, correctCount: 0, totalScore: 100, submittedAt: now, isLate: false,
    }));
    const analytics = getQuizAnalytics(quiz, submissions);
    assert.deepEqual(
      analytics.scoreBuckets.map((bucket) => ({ key: bucket.key, count: bucket.count, percent: bucket.percent })),
      [
        { key: "0-59", count: 1, percent: 20 },
        { key: "60-69", count: 1, percent: 20 },
        { key: "70-79", count: 1, percent: 20 },
        { key: "80-89", count: 1, percent: 20 },
        { key: "90-100", count: 1, percent: 20 },
      ],
    );
  });

  it("keeps the test fixture free of product-only fields", () => {
    assert.equal("mode" in TEST_GENERATION_REQUEST, false);
  });
});
