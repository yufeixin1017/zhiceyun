import type { Quiz, Submission } from "./domain";
import { isAnswerCorrect } from "./scoring";

export type KnowledgePointStat = {
  knowledgePoint: string;
  questionCount: number;
  questionIds: string[];
  masteryRate: number;
  averageScoreRate: number;
  isWeak: boolean;
};

export type ScoreBucket = {
  key: "0-59" | "60-69" | "70-79" | "80-89" | "90-100";
  label: string;
  count: number;
  percent: number;
};

function normalizeKnowledgePoint(value: string): string {
  return value.normalize("NFKC").trim().toLocaleLowerCase().replace(/\s+/g, " ");
}

function getBucketKey(scoreRate: number): ScoreBucket["key"] {
  if (scoreRate < 60) return "0-59";
  if (scoreRate < 70) return "60-69";
  if (scoreRate < 80) return "70-79";
  if (scoreRate < 90) return "80-89";
  return "90-100";
}

export function getQuizAnalytics(quiz: Quiz, submissions: Submission[]) {
  const count = submissions.length;
  const averageScore = count ? Math.round((submissions.reduce((sum, item) => sum + item.score, 0) / count) * 10) / 10 : 0;
  const averageRate = count ? Math.round(submissions.reduce((sum, item) => sum + (item.score / item.totalScore) * 100, 0) / count) : 0;
  const highestScore = count ? Math.max(...submissions.map((item) => item.score)) : 0;
  const passRate = count ? Math.round((submissions.filter((item) => (item.score / item.totalScore) * 100 >= 60).length / count) * 100) : 0;

  const questionStats = quiz.questions.map((question) => {
    const earnedScores = submissions.map((submission) => {
      const detail = submission.answerDetails?.[question.id];
      if (detail) {
        return { correct: detail.isCorrect, earned: detail.earnedScore };
      }
      const correct = isAnswerCorrect(question, submission.answers[question.id] ?? []);
      return { correct, earned: correct ? question.score : 0 };
    });
    const correctCount = earnedScores.filter((item) => item.correct).length;
    const totalEarned = earnedScores.reduce((sum, item) => sum + item.earned, 0);
    const averageScoreRate = count && question.score > 0
      ? Math.round((totalEarned / (count * question.score)) * 100)
      : 0;
    return {
      question,
      correctCount,
      correctRate: count ? Math.round((correctCount / count) * 100) : 0,
      averageScoreRate,
    };
  });

  // 按规范化知识点名称真正聚合，避免同名知识点拆分显示。
  const kpMap = new Map<string, {
    knowledgePoint: string;
    questionIds: string[];
    sumCorrectRates: number;
    sumScoreRates: number;
  }>();
  for (const stat of questionStats) {
    const key = normalizeKnowledgePoint(stat.question.knowledgePoint);
    if (!kpMap.has(key)) {
      kpMap.set(key, {
        knowledgePoint: stat.question.knowledgePoint.trim(),
        questionIds: [],
        sumCorrectRates: 0,
        sumScoreRates: 0,
      });
    }
    const entry = kpMap.get(key)!;
    entry.questionIds.push(stat.question.id);
    entry.sumCorrectRates += stat.correctRate;
    entry.sumScoreRates += stat.averageScoreRate;
  }

  const knowledgePointStats: KnowledgePointStat[] = [...kpMap.values()].map((entry) => {
    const questionCount = entry.questionIds.length;
    const masteryRate = count ? Math.round(entry.sumCorrectRates / questionCount) : 0;
    const averageScoreRate = count ? Math.round(entry.sumScoreRates / questionCount) : 0;
    return {
      knowledgePoint: entry.knowledgePoint,
      questionCount,
      questionIds: entry.questionIds,
      masteryRate,
      averageScoreRate,
      isWeak: count > 0 && masteryRate < 60,
    };
  });

  const bucketDefs: Array<{ key: ScoreBucket["key"]; label: string }> = [
    { key: "0-59", label: "< 60" },
    { key: "60-69", label: "60–69" },
    { key: "70-79", label: "70–79" },
    { key: "80-89", label: "80–89" },
    { key: "90-100", label: "90–100" },
  ];
  const bucketCounts = new Map<ScoreBucket["key"], number>(bucketDefs.map((b) => [b.key, 0]));
  for (const submission of submissions) {
    const rate = submission.totalScore > 0 ? (submission.score / submission.totalScore) * 100 : 0;
    const key = getBucketKey(rate);
    bucketCounts.set(key, (bucketCounts.get(key) ?? 0) + 1);
  }
  const scoreBuckets: ScoreBucket[] = bucketDefs.map((def) => {
    const bucketCount = bucketCounts.get(def.key) ?? 0;
    return {
      key: def.key,
      label: def.label,
      count: bucketCount,
      percent: count ? Math.round((bucketCount / count) * 100) : 0,
    };
  });

  return {
    count,
    averageScore,
    averageRate,
    highestScore,
    passRate,
    questionStats,
    knowledgePointStats,
    scoreBuckets,
  };
}
