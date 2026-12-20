import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";

async function loadEnvLocal() {
  try {
    const content = await readFile(path.resolve(".env.local"), "utf8");
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const idx = trimmed.indexOf("=");
      if (idx > 0) {
        const key = trimmed.slice(0, idx).trim();
        const val = trimmed.slice(idx + 1).trim().replace(/^["']|["']$/g, "");
        if (!process.env[key]) process.env[key] = val;
      }
    }
  } catch {
    // ignore missing .env.local
  }
}

async function runOfflineEval() {
  // 确保 .test-dist 已由 tsconfig.test.json 编译
  execSync("node -e \"require('node:fs').rmSync('.test-dist',{recursive:true,force:true})\" && ./node_modules/.bin/tsc -p tsconfig.test.json", {
    stdio: "pipe",
  });

  const { normalizeAiQuestions } = await import("../.test-dist/lib/ai-generator.js");
  const { applyCriticRevisions } = await import("../.test-dist/lib/ai-agent.js");
  const { clampRubricDetails, rebalanceRubric } = await import("../.test-dist/lib/scoring.js");
  const { getQuizAnalytics } = await import("../.test-dist/lib/analytics.js");
  const { extractLectureFile } = await import("../.test-dist/lib/file-extractor.js");
  const { toPublicQuiz } = await import("../.test-dist/lib/public-quiz.js");

  const results = [];
  const check = async (suite, total, fn) => {
    const start = Date.now();
    const passed = await fn();
    results.push({ suite, passed, total, rate: `${Math.round((passed / total) * 100)}%`, ms: Date.now() - start });
  };

  // 1. 畸形模型输出归一化鲁棒性评测（6 组代表性变体）
  await check("畸形 JSON 归一化鲁棒性", 6, async () => {
    let ok = 0;
    const req = {
      courseName: "数据结构",
      topic: "栈与队列",
      sourceContent: "栈遵循后进先出，队列遵循先进先出。",
      questionCount: 1,
      questionTypes: ["single_choice"],
      difficulty: "medium",
      durationMinutes: 10,
    };
    const cases = [
      { questions: [{ type: "single", question: "变体1：栈原则？", choices: ["A", "B", "C", "D"], answer: "A", explanation: "解析", knowledgePoint: "栈" }] },
      { data: { questions: [{ type: "单选题", stem: "变体2：栈原则？", options: { A: "LIFO", B: "FIFO", C: "随机", D: "树" }, correct_answer: "(A) LIFO", analysis: "解析", knowledge_point: "栈" }] } },
      { quiz: { questions: [{ type: "single_choice", title: "变体3：队列？", options: [{ key: "A", label: "FIFO" }, { key: "B", label: "LIFO" }, { key: "C", label: "优先" }, { key: "D", label: "无" }], answer: ["答案：A"], rationale: "解析", knowledge: "队列" }] } },
      [{ type: "单选", questionText: "变体4：裸数组？", options: ["一", "二", "三", "四"], correctAnswer: { id: "B" }, explanation: "解析", 知识点: "栈" }],
      { questions: [{ type: "single_choice", 题干: "变体5：全中文字段？", 选项: ["甲", "乙", "丙", "丁"], 答案: "C", 解析: "解析", 知识点: "队列" }] },
      { questions: [{ type: "single_choice", stem: "变体6：非法缺失题干测试", options: ["A", "B", "C", "D"], answer: ["Z"], explanation: "解析", knowledgePoint: "栈" }] },
    ];
    for (let i = 0; i < 5; i += 1) {
      const parsed = normalizeAiQuestions(cases[i], req);
      if (parsed.length === 1 && parsed[0].score === 100) ok += 1;
    }
    // 第 6 组必须被严格拦截（不能静默放过）
    let rejected = false;
    try { normalizeAiQuestions(cases[5], req); } catch { rejected = true; }
    if (rejected) ok += 1;
    return ok;
  });

  // 2. Rubric 分值守恒与防越界 Clamp
  await check("Rubric 守恒与防越界 Clamp", 5, async () => {
    let ok = 0;
    for (const target of [10, 16, 17, 25, 33]) {
      const balanced = rebalanceRubric([
        { point: "定义", score: 2 },
        { point: "原理", score: 3 },
        { point: "应用", score: 2 },
      ], target);
      const sumOk = balanced.reduce((s, r) => s + r.score, 0) === target && balanced.every((r) => r.score >= 1);
      const clamped = clampRubricDetails(balanced, balanced.map(() => ({ earnedScore: 999, comment: "越界" })));
      if (sumOk && clamped.earnedScore === target) ok += 1;
    }
    return ok;
  });

  // 3. Critic 审校合并与容错
  await check("Critic 审校合并容错", 2, async () => {
    const base = [{
      id: "q1", type: "true_false", stem: "原题", options: [], answer: ["true"],
      explanation: "解析", knowledgePoint: "KP", score: 100,
    }];
    const good = applyCriticRevisions(base, {
      passed: true,
      summary: "ok",
      revisions: [{ questionIndex: 0, issue: "微调", fixSummary: "优化", revisedQuestion: { ...base[0], stem: "优化后" } }],
    }, "KP");
    const bad = applyCriticRevisions(base, {
      passed: false,
      summary: "bad",
      revisions: [{ questionIndex: 0, issue: "坏稿", fixSummary: "拦截", revisedQuestion: { ...base[0], answer: ["not_bool"] } }],
    }, "KP");
    return (good.questions[0].stem === "优化后" ? 1 : 0) + (bad.questions[0].stem === "原题" ? 1 : 0);
  });

  // 4. 知识点同名聚合与分数段分布
  await check("学情聚合准确性", 2, async () => {
    const now = new Date().toISOString();
    const quiz = {
      id: "eval-q", title: "评测", courseName: "课", topic: "题", sourceContent: "足够长的课堂内容描述文本",
      difficulty: "medium", durationMinutes: 10, status: "published", createdAt: now, updatedAt: now,
      questions: [
        { id: "1", type: "true_false", stem: "t1", options: [], answer: ["true"], explanation: "e", knowledgePoint: "循环队列", score: 50 },
        { id: "2", type: "true_false", stem: "t2", options: [], answer: ["true"], explanation: "e", knowledgePoint: " 循环队列 ", score: 50 },
      ],
    };
    const sub = { id: "s1", quizId: "eval-q", studentName: "甲", answers: { "1": ["true"], "2": ["false"] }, score: 50, correctCount: 1, totalScore: 100, submittedAt: now, isLate: false };
    const analytics = getQuizAnalytics(quiz, [sub]);
    return (analytics.knowledgePointStats.length === 1 && analytics.knowledgePointStats[0].masteryRate === 50 ? 1 : 0)
      + (analytics.scoreBuckets[0].count === 1 ? 1 : 0);
  });

  // 5. 多格式课件提取
  await check("课件提取 (MD/DOCX/PPTX)", 3, async () => {
    let ok = 0;
    const md = await extractLectureFile("a.md", new TextEncoder().encode("# 标题\n这是一段超过十个字符的讲义内容。"));
    if (md.text.includes("讲义内容")) ok += 1;

    const docxZip = new JSZip();
    docxZip.file("word/document.xml", "<w:document><w:body><w:p><w:r><w:t>DOCX 测试讲义段落内容在这里</w:t></w:r></w:p></w:body></w:document>");
    const docx = await extractLectureFile("a.docx", await docxZip.generateAsync({ type: "uint8array" }));
    if (docx.text.includes("DOCX 测试讲义")) ok += 1;

    const pptxZip = new JSZip();
    pptxZip.file("ppt/slides/slide1.xml", "<p:sld><a:p><a:r><a:t>PPTX 第一页核心概念测试内容</a:t></a:r></a:p></p:sld>");
    const pptx = await extractLectureFile("a.pptx", await pptxZip.generateAsync({ type: "uint8array" }));
    if (pptx.text.includes("第一页核心概念")) ok += 1;
    return ok;
  });

  // 6. 答案与 Rubric 绝对隔离
  await check("答案与 Rubric 隔离红线", 1, async () => {
    const now = new Date().toISOString();
    const pub = toPublicQuiz({
      id: "q", title: "测验", courseName: "课", topic: "题", sourceContent: "足够长的课堂内容描述文本",
      difficulty: "medium", durationMinutes: 10, status: "published", createdAt: now, updatedAt: now,
      questions: [{
        id: "1", type: "short_answer", stem: "简答", options: [], answer: ["SECRET_ANS"],
        explanation: "SECRET_EXP", knowledgePoint: "KP", score: 100,
        rubric: [{ point: "SECRET_RUBRIC", score: 100 }], criticNote: "SECRET_CRITIC",
      }],
    });
    const raw = JSON.stringify(pub);
    assert.equal(raw.includes("SECRET_"), false);
    return 1;
  });

  console.log("\n### 智测云 V2 离线确定性评测报告\n");
  console.log("| 评测维度 | 通过 / 总数 | 通过率 | 耗时 |");
  console.log("|---|---:|---:|---:|");
  let allPassed = 0;
  let allTotal = 0;
  for (const r of results) {
    allPassed += r.passed;
    allTotal += r.total;
    console.log(`| ${r.suite} | ${r.passed} / ${r.total} | ${r.rate} | ${r.ms}ms |`);
  }
  console.log(`\n**总计：${allPassed} / ${allTotal}（${Math.round((allPassed / allTotal) * 100)}%）**\n`);
  if (allPassed !== allTotal) process.exit(1);
}

async function runLiveEval() {
  await loadEnvLocal();
  if (!process.env.AI_API_KEY) {
    console.log("[eval --live] 未检测到 AI_API_KEY，跳过在线基准测试。");
    return;
  }
  const { runQuizGenerationAgent } = await import("../.test-dist/lib/ai-agent.js");
  const { gradeShortAnswer } = await import("../.test-dist/lib/ai-grader.js");

  console.log("### 在线 DeepSeek 端到端基准评测（--live）\n");
  const t0 = Date.now();
  const stages = [];
  const { questions, trace } = await runQuizGenerationAgent({
    courseName: "数据结构",
    topic: "栈与队列的应用",
    sourceContent: "栈遵循后进先出（LIFO）原则，常用于括号匹配、表达式求值与 DFS。队列遵循先进先出（FIFO）原则，常用于 BFS 与任务缓冲。循环队列采用牺牲一个存储单元判满时，队满条件为 (rear + 1) % maxSize == front。",
    questionCount: 4,
    questionTypes: ["single_choice", "multiple_choice", "fill_blank", "short_answer"],
    difficulty: "medium",
    durationMinutes: 10,
  }, (event) => {
    if (event.type === "stage" && event.status === "done") stages.push(event.stage);
  });
  const totalScore = questions.reduce((s, q) => s + q.score, 0);
  const shortQ = questions.find((q) => q.type === "short_answer");
  let gradeMsg = "无简答题";
  if (shortQ) {
    const graded = await gradeShortAnswer(shortQ, "栈是后进先出，队列是先进先出，循环队列通过取模避免假溢出。", "数据结构讲义");
    gradeMsg = `${graded.earnedScore}/${shortQ.score}（置信度：${graded.confidence}）`;
  }
  console.log(`- 生成耗时：${((Date.now() - t0) / 1000).toFixed(2)}s`);
  console.log(`- 完成阶段：${stages.join(" → ")}`);
  console.log(`- 题量 / 总分：${questions.length} 题 / ${totalScore} 分`);
  console.log(`- Critic 修订数：${trace.criticRevisions.length}`);
  console.log(`- 简答题 AI Rubric 试评：${gradeMsg}\n`);
}

await runOfflineEval();
if (process.argv.includes("--live")) {
  await runLiveEval();
}
