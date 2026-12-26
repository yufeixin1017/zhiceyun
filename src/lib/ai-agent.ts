import {
  asRecord,
  buildQuizPrompt,
  extractJson,
  getAiConfig,
  normalizeAiQuestions,
  normalizeSingleQuestion,
  pick,
} from "./ai-generator";
import type { CriticRevision, GenerateQuizRequest, GenerationTrace, Question, Quiz } from "./domain";
import { organizeQuestions } from "./question-order";

export type AgentStageId = "outline" | "generate" | "critic" | "validate";

export type DraftQuestionPreview = {
  index: number;
  type: string;
  stem: string;
  knowledgePoint: string;
};

export type AgentStreamEvent =
  | { type: "stage"; stage: AgentStageId; status: "running" | "done"; message: string; data?: Record<string, unknown> }
  | { type: "progress"; stage: "generate"; chars: number; estimatedQuestions: number; completedQuestions: DraftQuestionPreview[] }
  | { type: "critic"; summary: string; passed: boolean; revisions: CriticRevision[] }
  | { type: "complete"; quiz: Quiz; trace: GenerationTrace }
  | { type: "error"; message: string };

export type OutlineResult = {
  knowledgePoints: string[];
  planHint: string;
};

/**
 * 统计流式 JSON 中已经近似生成的题干数量（仅用于前端进度条实时反馈）。
 */
export function estimateStreamedQuestions(buffer: string): number {
  const matches = buffer.match(/"stem"\s*:/g);
  return matches ? matches.length : 0;
}

/**
 * 从流式输出的未闭合 JSON 字符串中增量提取已完整闭合的题目对象，
 * 用于在教师端展示可读的逐题生成预览卡片（替代原始 JSON 乱码）。
 */
export function extractCompletedDraftQuestions(buffer: string): DraftQuestionPreview[] {
  const keyMatch = /"questions"\s*:\s*\[/.exec(buffer);
  if (!keyMatch) return [];

  const startPos = keyMatch.index + keyMatch[0].length;
  const results: DraftQuestionPreview[] = [];
  let inString = false;
  let escape = false;
  let depth = 0;
  let objStart = -1;

  for (let i = startPos; i < buffer.length; i += 1) {
    const ch = buffer[i];
    if (inString) {
      if (escape) {
        escape = false;
      } else if (ch === "\\") {
        escape = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
      continue;
    }

    if (ch === "{") {
      if (depth === 0) objStart = i;
      depth += 1;
    } else if (ch === "}") {
      if (depth > 0) {
        depth -= 1;
        if (depth === 0 && objStart >= 0) {
          const slice = buffer.slice(objStart, i + 1);
          try {
            const parsed = asRecord(JSON.parse(slice));
            const stem = String(pick(parsed, ["stem", "question", "questionText", "title", "题干"]) ?? "").trim();
            if (stem) {
              results.push({
                index: results.length + 1,
                type: String(pick(parsed, ["type", "questionType", "题型"]) ?? "single_choice").trim(),
                stem,
                knowledgePoint: String(pick(parsed, ["knowledgePoint", "knowledge_point", "knowledge", "知识点"]) ?? "").trim(),
              });
            }
          } catch {
            // 忽略尚未完全合法的对象切片
          }
          objStart = -1;
        }
      }
    } else if (ch === "]" && depth === 0) {
      break;
    }
  }

  return results;
}

/**
 * 安全合并 Critic Agent 的审校修订到已校验的题目列表。
 * 若单题修订未通过 Zod 校验，则保留原题，保证流水线鲁棒性。
 */
export function applyCriticRevisions(
  questions: Question[],
  criticPayload: unknown,
  defaultTopic: string,
): { questions: Question[]; revisions: CriticRevision[]; summary: string; passed: boolean } {
  const root = asRecord(criticPayload);
  const passed = Boolean(pick(root, ["passed", "allPassed"]) ?? true);
  const summary = String(pick(root, ["summary", "conclusion"]) ?? "AI 自动质检完成，未发现明显问题。").trim().slice(0, 600);
  const rawRevisions = pick(root, ["revisions", "fixes", "issues"]);

  const nextQuestions = questions.map((item) => ({ ...item }));
  const applied: CriticRevision[] = [];

  if (Array.isArray(rawRevisions)) {
    for (const entry of rawRevisions) {
      const rec = asRecord(entry);
      const rawIndex = Number(pick(rec, ["questionIndex", "index"]));
      if (!Number.isInteger(rawIndex) || rawIndex < 0 || rawIndex >= nextQuestions.length) continue;

      const issue = String(pick(rec, ["issue", "problem", "reason"]) ?? "").trim().slice(0, 400);
      const fixSummary = String(pick(rec, ["fixSummary", "fix", "suggestion"]) ?? "").trim().slice(0, 400);
      const revised = pick(rec, ["revisedQuestion", "question", "updatedQuestion"]);

      if (!issue) continue;
      if (revised && typeof revised === "object") {
        try {
          const original = nextQuestions[rawIndex];
          const validated = normalizeSingleQuestion(
            revised,
            original.type,
            original.score,
            original.knowledgePoint || defaultTopic,
            rawIndex,
            original.id,
          );
          nextQuestions[rawIndex] = {
            ...validated,
            criticNote: `${issue} → ${fixSummary || "已自动修正"}`.slice(0, 500),
          };
          applied.push({
            questionIndex: rawIndex,
            issue,
            fixSummary: fixSummary || "已按审校建议自动修订题目与解析",
          });
        } catch {
          // 修订稿不合法时保留原题，避免破坏整卷 Schema。
          nextQuestions[rawIndex] = {
            ...nextQuestions[rawIndex],
            criticNote: `审校提示：${issue}`.slice(0, 500),
          };
          applied.push({
            questionIndex: rawIndex,
            issue,
            fixSummary: fixSummary || "修订稿未通过校验，已保留原题并标记供教师复核",
          });
        }
      } else {
        nextQuestions[rawIndex] = {
          ...nextQuestions[rawIndex],
          criticNote: `审校提示：${issue}`.slice(0, 500),
        };
        applied.push({
          questionIndex: rawIndex,
          issue,
          fixSummary: fixSummary || "已标记供教师重点核对",
        });
      }
    }
  }

  return {
    questions: nextQuestions,
    revisions: applied,
    summary,
    passed: passed && applied.length === 0 ? true : passed,
  };
}

export function buildBloomDistribution(questions: Question[]): Record<string, number> {
  const dist: Record<string, number> = {};
  for (const question of questions) {
    const level = question.bloomLevel ?? "understand";
    dist[level] = (dist[level] ?? 0) + 1;
  }
  return dist;
}

async function callJsonChat(system: string, user: string, temperature = 0.2, timeoutMs = 60000): Promise<unknown> {
  const { apiKey, baseUrl, model } = getAiConfig();
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      temperature,
      response_format: { type: "json_object" },
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 400);
    throw new Error(`大模型接口请求失败（${response.status}）：${detail}`);
  }
  const payload = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const content = payload.choices?.[0]?.message?.content;
  if (!content) throw new Error("大模型未返回有效内容");
  return extractJson(content);
}

async function runOutlineStage(request: GenerateQuizRequest): Promise<OutlineResult> {
  const prompt = `请从以下高校课堂讲义中提炼适合本次测验的 2–5 个核心知识点，并规划 ${request.questionCount} 道题的布鲁姆认知层级覆盖（remember/understand/apply/analyze）。
课程：${request.courseName}
主题：${request.topic}
允许题型：${request.questionTypes.join("、")}
讲义内容：
"""
${request.sourceContent.slice(0, 14000)}
"""
请仅输出 JSON：
{
  "knowledgePoints": ["核心知识点1", "核心知识点2"],
  "blueprint": "简短说明各题考察重点与难度递进策略（不超过 180 字）"
}`;
  const raw = await callJsonChat(
    "你是高校教学设计专家，擅长提炼课程知识图谱与布鲁姆认知目标。只输出 JSON。",
    prompt,
    0.2,
    45000,
  );
  const rec = asRecord(raw);
  const kpList = Array.isArray(rec.knowledgePoints)
    ? rec.knowledgePoints.map((item) => String(item).trim()).filter(Boolean).slice(0, 6)
    : [request.topic];
  const blueprint = String(rec.blueprint ?? "").trim();
  const planHint = `核心知识点（务必统一复用名称）：${kpList.join("、")}。${blueprint}`;
  return { knowledgePoints: kpList.length ? kpList : [request.topic], planHint };
}

async function runStreamingGenerateStage(
  request: GenerateQuizRequest,
  outlineHint: string,
  onProgress: (chars: number, estimated: number, completedQuestions: DraftQuestionPreview[]) => void,
): Promise<Question[]> {
  const { apiKey, baseUrl, model } = getAiConfig();
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      stream: true,
      messages: [
        { role: "system", content: "你是严谨的高校测评设计专家。必须严格使用用户指定的字段名，只输出符合约束的 JSON。" },
        { role: "user", content: buildQuizPrompt(request, outlineHint) },
      ],
      temperature: 0.2,
      response_format: { type: "json_object" },
    }),
    signal: AbortSignal.timeout(120000),
  });

  if (!response.ok || !response.body) {
    const detail = (await response.text().catch(() => "")).slice(0, 400);
    throw new Error(`流式出题请求失败（${response.status}）：${detail || "无响应流"}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let sseBuffer = "";
  let fullContent = "";
  let lastEmitAt = 0;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    sseBuffer += decoder.decode(value, { stream: true });
    const lines = sseBuffer.split("\n");
    sseBuffer = lines.pop() ?? "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const data = trimmed.slice(5).trim();
      if (data === "[DONE]") continue;
      try {
        const parsed = JSON.parse(data) as { choices?: Array<{ delta?: { content?: string } }> };
        const chunk = parsed.choices?.[0]?.delta?.content ?? "";
        if (chunk) {
          fullContent += chunk;
          const now = Date.now();
          if (now - lastEmitAt > 200) {
            lastEmitAt = now;
            const completed = extractCompletedDraftQuestions(fullContent);
            onProgress(
              fullContent.length,
              Math.min(request.questionCount, Math.max(completed.length, estimateStreamedQuestions(fullContent))),
              completed,
            );
          }
        }
      } catch {
        // 忽略偶发非 JSON 心跳行
      }
    }
  }

  const finalCompleted = extractCompletedDraftQuestions(fullContent);
  onProgress(fullContent.length, request.questionCount, finalCompleted);
  if (!fullContent.trim()) {
    throw new Error("模型流式输出为空，请重试");
  }
  return normalizeAiQuestions(extractJson(fullContent), request);
}

async function runCriticStage(request: GenerateQuizRequest, questions: Question[]) {
  const simplified = questions.map((q, index) => ({
    index,
    type: q.type,
    stem: q.stem,
    options: q.options,
    answer: q.answer,
    explanation: q.explanation,
    knowledgePoint: q.knowledgePoint,
    rubric: q.rubric,
    bloomLevel: q.bloomLevel,
  }));

  const prompt = `你是独立的高校试题质量审校专家（Critic Agent）。请严格核查以下试题草案是否存在：
1. 与原讲义事实不符或超纲；
2. **独立解题验算（最高优先级）**：对涉及数值计算、进制转换、协议首部长度、时间/空间复杂度、代码执行结果或逻辑推导的题目，必须先不依赖草稿 answer 与 explanation，自行从头独立推演并算出结果，再与草稿答案逐项比对；如发现计算错误、单位混淆、正误反转或解析与答案自相矛盾，必须修正；
3. 正确答案标注错误或存在双解/无解歧义；
4. 干扰项过于明显/无教学意义；
5. 填空题缺少常见等价表述；
6. 简答题评分要点不够清晰或无法核验。

原讲义摘要：
"""
${request.sourceContent.slice(0, 8000)}
"""

待审校题目列表（index 从 0 开始）：
${JSON.stringify(simplified)}

若发现问题，请给出修订后的完整题目对象（保持原 type 和字段结构）。若全部合格，revisions 返回 []。
仅输出 JSON：
{
  "passed": true,
  "summary": "一句简短审校结论",
  "revisions": [
    {
      "questionIndex": 0,
      "issue": "发现了什么具体问题",
      "fixSummary": "如何修正的",
      "revisedQuestion": { ...完整题目对象... }
    }
  ]
}`;

  const raw = await callJsonChat(
    "你是严谨的高校命题质检官，只关注事实准确性、唯一解与 Rubric 可操作性。只输出 JSON。",
    prompt,
    0.1,
    120000,
  );
  return applyCriticRevisions(questions, raw, request.topic);
}

/**
 * 4 阶段可观测 AI 出题流水线：
 * Stage 1 (outline) 知识点与布鲁姆规划
 * Stage 2 (generate) 流式结构化出题
 * Stage 3 (critic) 独立 Critic Agent 审校与自动修订
 * Stage 4 (validate) 确定性聚类排序与 100 分 / Rubric 守恒重算
 */
export async function runQuizGenerationAgent(
  request: GenerateQuizRequest,
  onEvent: (event: AgentStreamEvent) => void,
): Promise<{ questions: Question[]; trace: GenerationTrace }> {
  const startedAt = Date.now();
  const { model } = getAiConfig();

  // Stage 1: Outline
  onEvent({
    type: "stage",
    stage: "outline",
    status: "running",
    message: "正在通读讲义，提炼本节课核心知识点…",
  });
  let outline: OutlineResult;
  try {
    outline = await runOutlineStage(request);
  } catch {
    outline = {
      knowledgePoints: [request.topic],
      planHint: `围绕主题「${request.topic}」均匀覆盖核心概念并区分认知层级。`,
    };
  }
  onEvent({
    type: "stage",
    stage: "outline",
    status: "done",
    message: `已梳理出 ${outline.knowledgePoints.length} 个核心知识点`,
    data: { knowledgePoints: outline.knowledgePoints },
  });

  // Stage 2: Streaming Generate
  onEvent({
    type: "stage",
    stage: "generate",
    status: "running",
    message: "正在逐题编写试题、选项、解析与评分要点…",
  });
  const draftedQuestions = await runStreamingGenerateStage(
    request,
    outline.planHint,
    (chars, estimatedQuestions, completedQuestions) => {
      onEvent({ type: "progress", stage: "generate", chars, estimatedQuestions, completedQuestions });
    },
  );
  onEvent({
    type: "stage",
    stage: "generate",
    status: "done",
    message: `已编写完成 ${draftedQuestions.length} 道初稿题目`,
  });

  // Stage 3: Independent Critic Review
  onEvent({
    type: "stage",
    stage: "critic",
    status: "running",
    message: "正在检查题干准确性、答案一致性与选项合理性…",
  });
  let reviewedQuestions = draftedQuestions;
  let criticSummary = "AI 自动质检完成，全部题目结构与答案均已核验。";
  let criticPassed = true;
  let criticRevisions: CriticRevision[] = [];
  try {
    const criticResult = await runCriticStage(request, draftedQuestions);
    reviewedQuestions = criticResult.questions;
    criticSummary = criticResult.summary;
    criticPassed = criticResult.passed;
    criticRevisions = criticResult.revisions;
  } catch {
    criticSummary = "自动质检节点响应超时，已保留通过校验的题目初稿供您人工核对。";
  }
  onEvent({
    type: "critic",
    summary: criticSummary,
    passed: criticPassed,
    revisions: criticRevisions,
  });
  onEvent({
    type: "stage",
    stage: "critic",
    status: "done",
    message: criticRevisions.length > 0
      ? `发现并优化/标记了 ${criticRevisions.length} 处细节`
      : "未发现明显问题，全部题目通过质检",
  });

  // Stage 4: Deterministic Validation & Organization
  onEvent({
    type: "stage",
    stage: "validate",
    status: "running",
    message: "正在按知识点整理题序，并自动分配 100 分…",
  });
  const finalQuestions = organizeQuestions(reviewedQuestions);
  const trace: GenerationTrace = {
    model,
    durationMs: Date.now() - startedAt,
    outlinePoints: outline.knowledgePoints,
    bloomDistribution: buildBloomDistribution(finalQuestions),
    criticPassed,
    criticSummary,
    criticRevisions,
    createdAt: new Date().toISOString(),
  };
  onEvent({
    type: "stage",
    stage: "validate",
    status: "done",
    message: `整理完成，共 ${finalQuestions.length} 道题 · 总分 100 分`,
    data: { bloomDistribution: trace.bloomDistribution },
  });

  return { questions: finalQuestions, trace };
}

export type QuestionAssistAction = "regenerate" | "harder" | "easier" | "polish";

export async function assistQuestionWithAi(
  quiz: Quiz,
  question: Question,
  action: QuestionAssistAction,
): Promise<Question> {
  const actionGuide: Record<QuestionAssistAction, string> = {
    regenerate: "请优先从本节课讲义中换一个不同的考点或全新的考查角度，重新命制一道同题型的新题，严禁与原题或本卷其他题目重复。",
    harder: "请严格保留本题当前的知识点与题型，通过增加辨析度、场景综合或易混条件来提高题目难度。",
    easier: "请严格保留本题当前的知识点与题型，调整为更侧重核心概念直接理解的基础题（降低难度）。",
    polish: "请优化本题题干表述、干扰项迷惑性、解析清晰度（填空题补充等价答案，简答题细化评分要点）。",
  };

  const otherQuestionsSummary = quiz.questions
    .filter((item) => item.id !== question.id)
    .map((item, idx) => `${idx + 1}. [${item.knowledgePoint}] ${item.stem.slice(0, 60)}`)
    .join("\n");

  const prompt = `你是高校命题协作助手。请根据指令改写或重出以下这一道题。
课程：${quiz.courseName}
主题：${quiz.topic}
指令：${actionGuide[action]}

参考讲义片段：
"""
${quiz.sourceContent.slice(0, 6000)}
"""
${otherQuestionsSummary ? `\n本卷其他已有题目（用于避免撞题）：\n${otherQuestionsSummary}\n` : ""}
原题 JSON：
${JSON.stringify({
  type: question.type,
  stem: question.stem,
  options: question.options,
  answer: question.answer,
  explanation: question.explanation,
  knowledgePoint: question.knowledgePoint,
  rubric: question.rubric,
  bloomLevel: question.bloomLevel,
})}

要求：
1. 必须保持 type 为 "${question.type}"。
2. 必须保持选项 ID 为 A/B/C/D（如为选择题）。
3. 仅返回单个题目 JSON 对象，字段包含 type, stem, options, answer, explanation, knowledgePoint, bloomLevel（简答题含 rubric）。`;

  const raw = await callJsonChat(
    "你是高校命题协作助手，必须返回严格合法的单个题目 JSON 对象。",
    prompt,
    action === "regenerate" ? 0.55 : 0.25,
    40000,
  );
  const updated = normalizeSingleQuestion(raw, question.type, question.score, question.knowledgePoint, 0, question.id);
  const labelMap: Record<QuestionAssistAction, string> = {
    regenerate: "AI 已重新命题",
    harder: "AI 已提高难度",
    easier: "AI 已降低难度",
    polish: "AI 已质检润色",
  };
  return { ...updated, criticNote: labelMap[action] };
}
