import type { GradeResult, Question, QuestionResult, RubricDetail, RubricItem } from "./domain";

export function normalizeText(value: string): string {
  return value.normalize("NFKC").trim().toLocaleLowerCase().replace(/\s+/g, " ");
}

function normalizeChoiceAnswer(answer: string[]): string[] {
  return [...new Set(answer.map((item) => item.trim().toUpperCase()))].sort();
}

export function isAnswerCorrect(question: Question, studentAnswer: string[] = []): boolean {
  if (studentAnswer.length === 0) return false;

  if (question.type === "short_answer") {
    return (studentAnswer[0] ?? "").trim().length > 0;
  }

  if (question.type === "fill_blank") {
    const answer = normalizeText(studentAnswer[0] ?? "");
    return answer.length > 0 && question.answer.some((accepted) => normalizeText(accepted) === answer);
  }

  const expected = normalizeChoiceAnswer(question.answer);
  const actual = normalizeChoiceAnswer(studentAnswer);
  return expected.length === actual.length && expected.every((item, index) => item === actual[index]);
}

export function gradeObjectiveQuestion(question: Question, studentAnswer: string[] = []): QuestionResult {
  const isCorrect = question.type === "short_answer" ? false : isAnswerCorrect(question, studentAnswer);
  return {
    questionId: question.id,
    earnedScore: isCorrect ? question.score : 0,
    isCorrect,
    studentAnswer,
    correctAnswer: question.answer,
    explanation: question.explanation,
  };
}

export function gradeSubmission(
  questions: Question[],
  answers: Record<string, string[]>,
): GradeResult {
  const results: QuestionResult[] = questions.map((question) =>
    gradeObjectiveQuestion(question, answers[question.id] ?? []),
  );

  return {
    score: results.reduce((sum, result) => sum + result.earnedScore, 0),
    correctCount: results.filter((result) => result.isCorrect).length,
    totalScore: questions.reduce((sum, question) => sum + question.score, 0),
    results,
  };
}

export function allocateScores(count: number, totalScore = 100): number[] {
  if (!Number.isInteger(count) || count < 1 || totalScore < count) {
    throw new Error("题量与总分设置无效");
  }
  const base = Math.floor(totalScore / count);
  const remainder = totalScore % count;
  return Array.from({ length: count }, (_, index) => base + (index < remainder ? 1 : 0));
}

/**
 * 按比例重新分配 Rubric 采分点分值，确保每项为正整数且总和严格等于 targetScore。
 */
export function rebalanceRubric(rubric: RubricItem[], targetScore: number): RubricItem[] {
  if (!rubric.length) return [];
  const safeTarget = Math.max(1, Math.round(targetScore));
  const items = rubric.slice(0, safeTarget);
  const rawTotal = items.reduce((sum, item) => sum + Math.max(1, item.score), 0);

  // 最大余数法分配，同时保证每项至少 1 分。
  const provisional = items.map((item) => {
    const exact = (Math.max(1, item.score) / rawTotal) * safeTarget;
    const floor = Math.max(1, Math.floor(exact));
    return { item, floor, remainder: exact - Math.floor(exact) };
  });

  let currentSum = provisional.reduce((sum, entry) => sum + entry.floor, 0);
  if (currentSum < safeTarget) {
    const order = provisional
      .map((entry, index) => ({ index, remainder: entry.remainder }))
      .sort((a, b) => b.remainder - a.remainder || a.index - b.index);
    let cursor = 0;
    while (currentSum < safeTarget) {
      provisional[order[cursor % order.length].index].floor += 1;
      currentSum += 1;
      cursor += 1;
    }
  } else if (currentSum > safeTarget) {
    const order = provisional
      .map((entry, index) => ({ index, score: entry.floor }))
      .sort((a, b) => b.score - a.score || a.index - b.index);
    let cursor = 0;
    while (currentSum > safeTarget) {
      const target = provisional[order[cursor % order.length].index];
      if (target.floor > 1) {
        target.floor -= 1;
        currentSum -= 1;
      }
      cursor += 1;
    }
  }

  return provisional.map((entry) => ({ point: entry.item.point, score: entry.floor }));
}

export function clampRubricDetails(
  rubric: RubricItem[],
  details: Array<{ point?: unknown; earnedScore?: unknown; met?: unknown; comment?: unknown }>,
): { rubricDetails: RubricDetail[]; earnedScore: number } {
  const normalized: RubricDetail[] = rubric.map((item, index) => {
    const raw = details[index] ?? {};
    const parsedScore = Number(raw.earnedScore);
    const earned = Number.isFinite(parsedScore)
      ? Math.max(0, Math.min(item.score, Math.round(parsedScore)))
      : (raw.met === true ? item.score : 0);
    return {
      point: item.point,
      maxScore: item.score,
      earnedScore: earned,
      met: earned >= item.score,
      comment: String(raw.comment ?? (earned >= item.score ? "已覆盖该采分点" : "未完整覆盖该采分点")).trim().slice(0, 500),
    };
  });
  return {
    rubricDetails: normalized,
    earnedScore: normalized.reduce((sum, item) => sum + item.earnedScore, 0),
  };
}
