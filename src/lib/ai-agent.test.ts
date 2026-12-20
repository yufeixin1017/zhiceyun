import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyCriticRevisions, buildBloomDistribution, estimateStreamedQuestions, extractCompletedDraftQuestions } from "./ai-agent";
import { normalizeAiQuestions } from "./ai-generator";
import type { GenerateQuizRequest, Question } from "./domain";

describe("AI multi-stage agent helpers", () => {
  it("estimates streamed question count accurately from partial JSON", () => {
    assert.equal(estimateStreamedQuestions('{"questions": [{"stem": "q1"'), 1);
    assert.equal(estimateStreamedQuestions('{"questions": [{"stem": "q1"},{"stem":"q2"}'), 2);
  });

  it("extracts readable completed question previews from partial streamed JSON", () => {
    const partial = '{"questions":[{"type":"single_choice","stem":"什么是 SDN 控制转发分离？","knowledgePoint":"SDN 架构"},{"type":"true_false","stem":"未闭合的题干';
    const previews = extractCompletedDraftQuestions(partial);
    assert.equal(previews.length, 1);
    assert.equal(previews[0].index, 1);
    assert.equal(previews[0].type, "single_choice");
    assert.equal(previews[0].stem, "什么是 SDN 控制转发分离？");
    assert.equal(previews[0].knowledgePoint, "SDN 架构");
  });

  it("normalizes short_answer questions with rubric totaling exact question score", () => {
    const request: GenerateQuizRequest = {
      courseName: "机器学习",
      topic: "过拟合",
      sourceContent: "过拟合指训练集误差低但测试集误差高，可通过正则化和早停缓解。",
      questionCount: 3,
      questionTypes: ["single_choice", "fill_blank", "short_answer"],
      difficulty: "medium",
      durationMinutes: 10,
    };
    const raw = {
      questions: [
        {
          type: "single",
          question: "哪种方法可以缓解过拟合？",
          options: [
            { id: "A", text: "正则化" },
            { id: "B", text: "增加参数" },
            { id: "C", text: "减少数据" },
            { id: "D", text: "关闭早停" },
          ],
          answer: "A",
          explanation: "正则化限制模型复杂度。",
          knowledgePoint: "过拟合",
          bloomLevel: "understand",
        },
        {
          type: "fill_blank",
          stem: "训练集表现好而测试集差的现象称为____。",
          options: [],
          answer: ["过拟合", "过度拟合"],
          explanation: "泛化误差显著高于训练误差。",
          knowledgePoint: "过拟合",
          bloomLevel: "记忆",
        },
        {
          type: "简答题",
          stem: "请简述过拟合的成因与缓解措施。",
          options: [],
          answer: ["成因包括模型过于复杂或数据不足；措施包括正则化、数据增强和早停。"],
          rubric: [
            { point: "说明成因", score: 1 },
            { point: "列举缓解措施", score: 1 },
          ],
          explanation: "从偏差-方差权衡角度说明。",
          knowledgePoint: "过拟合",
          bloomLevel: "apply",
        },
      ],
    };

    const questions = normalizeAiQuestions(raw, request);
    assert.equal(questions.length, 3);
    assert.equal(questions[2].type, "short_answer");
    assert.equal(questions[1].bloomLevel, "remember");
    assert.equal(questions[2].rubric?.reduce((s, r) => s + r.score, 0), questions[2].score);
  });

  it("applies valid critic revisions and preserves original question on invalid revision", () => {
    const baseQuestions: Question[] = [
      {
        id: "q-1",
        type: "single_choice",
        stem: "原题干 1",
        options: [
          { id: "A", text: "A1" },
          { id: "B", text: "B1" },
          { id: "C", text: "C1" },
          { id: "D", text: "D1" },
        ],
        answer: ["A"],
        explanation: "原解析",
        knowledgePoint: "知识点1",
        bloomLevel: "understand",
        score: 50,
      },
      {
        id: "q-2",
        type: "true_false",
        stem: "原题干 2",
        options: [],
        answer: ["true"],
        explanation: "原解析 2",
        knowledgePoint: "知识点2",
        bloomLevel: "remember",
        score: 50,
      },
    ];

    const criticOutput = {
      passed: true,
      summary: "优化了第 1 题干扰项并提示第 2 题复核",
      revisions: [
        {
          questionIndex: 0,
          issue: "题干表达不够准确",
          fixSummary: "补充限定条件",
          revisedQuestion: {
            type: "single_choice",
            stem: "修订后的清晰题干 1",
            options: [
              { id: "A", text: "A1" },
              { id: "B", text: "B1" },
              { id: "C", text: "C1" },
              { id: "D", text: "D1" },
            ],
            answer: ["A"],
            explanation: "修订后解析",
            knowledgePoint: "知识点1",
            bloomLevel: "apply",
          },
        },
        {
          questionIndex: 1,
          issue: "修订稿测试异常",
          fixSummary: "非法答案",
          revisedQuestion: {
            type: "true_false",
            stem: "坏题干",
            options: [],
            answer: ["maybe"],
            explanation: "坏解析",
            knowledgePoint: "知识点2",
          },
        },
      ],
    };

    const result = applyCriticRevisions(baseQuestions, criticOutput, "默认主题");
    assert.equal(result.questions[0].stem, "修订后的清晰题干 1");
    assert.equal(result.questions[0].id, "q-1");
    assert.equal(result.questions[0].score, 50);
    assert.equal(result.questions[0].criticNote?.includes("补充限定条件"), true);
    assert.equal(result.questions[1].stem, "原题干 2", "非法修订必须保留原题");
    assert.equal(result.questions[1].criticNote?.includes("审校提示"), true);

    const bloom = buildBloomDistribution(result.questions);
    assert.deepEqual(bloom, { apply: 1, remember: 1 });
  });
});
