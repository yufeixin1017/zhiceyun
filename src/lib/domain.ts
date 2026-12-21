import { z } from "zod";

export const questionTypeSchema = z.enum([
  "single_choice",
  "multiple_choice",
  "true_false",
  "fill_blank",
  "short_answer",
]);

export const bloomLevelSchema = z.enum(["remember", "understand", "apply", "analyze"]);

export const rubricItemSchema = z.object({
  point: z.string().trim().min(1).max(300),
  score: z.number().int().positive().max(100),
});

export const rubricDetailSchema = z.object({
  point: z.string().trim().min(1).max(300),
  maxScore: z.number().int().positive().max(100),
  earnedScore: z.number().int().nonnegative().max(100),
  met: z.boolean(),
  comment: z.string().trim().max(500),
});

export const confidenceLevelSchema = z.enum(["high", "medium", "low"]);

export const answerDetailSchema = z.object({
  earnedScore: z.number().int().nonnegative().max(100),
  isCorrect: z.boolean(),
  aiFeedback: z.string().max(2000).optional(),
  rubricDetails: z.array(rubricDetailSchema).optional(),
  confidence: confidenceLevelSchema.optional(),
  teacherReviewed: z.boolean().optional(),
  teacherComment: z.string().max(1000).optional(),
});

export const criticRevisionSchema = z.object({
  questionIndex: z.number().int().nonnegative(),
  issue: z.string().trim().min(1).max(400),
  fixSummary: z.string().trim().min(1).max(400),
});

export const generationTraceSchema = z.object({
  model: z.string().max(120),
  durationMs: z.number().int().nonnegative(),
  outlinePoints: z.array(z.string().max(200)),
  bloomDistribution: z.record(z.string(), z.number().int().nonnegative()),
  criticPassed: z.boolean(),
  criticSummary: z.string().max(600),
  criticRevisions: z.array(criticRevisionSchema),
  createdAt: z.string(),
});

export const classDiagnosisSchema = z.object({
  summary: z.string().trim().min(1).max(1200),
  weakKnowledgePoints: z.array(z.object({
    knowledgePoint: z.string().max(200),
    masteryRate: z.number().min(0).max(100),
    reason: z.string().max(400),
  })),
  misconceptions: z.array(z.object({
    topic: z.string().max(200),
    detail: z.string().max(500),
    affectedHint: z.string().max(200),
  })),
  teachingPlan: z.array(z.object({
    minute: z.string().max(40),
    action: z.string().max(400),
  })),
  generatedAt: z.string(),
  submissionCount: z.number().int().nonnegative(),
});

export const questionSchema = z
  .object({
    id: z.string().min(1),
    type: questionTypeSchema,
    stem: z.string().trim().min(2).max(2000),
    options: z
      .array(z.object({ id: z.string().min(1), text: z.string().trim().min(1).max(1000) }))
      .default([]),
    answer: z.array(z.string().trim().min(1)).min(1),
    explanation: z.string().trim().min(1).max(3000),
    knowledgePoint: z.string().trim().min(1).max(200),
    score: z.number().int().positive().max(100),
    rubric: z.array(rubricItemSchema).optional(),
    bloomLevel: bloomLevelSchema.optional(),
    criticNote: z.string().trim().max(500).optional(),
  })
  .superRefine((question, context) => {
    const optionIds = new Set(question.options.map((option) => option.id));
    if (["single_choice", "multiple_choice"].includes(question.type)) {
      if (question.options.length < 2) {
        context.addIssue({ code: "custom", message: "选择题至少需要两个选项" });
      }
      if (optionIds.size !== question.options.length) {
        context.addIssue({ code: "custom", message: "选项编号不能重复" });
      }
      if (question.answer.some((answer) => !optionIds.has(answer))) {
        context.addIssue({ code: "custom", message: "选择题答案必须对应已有选项" });
      }
    } else if (question.options.length > 0) {
      context.addIssue({ code: "custom", message: "判断题、填空题和简答题不需要选项" });
    }
    if (question.type === "single_choice" && question.answer.length !== 1) {
      context.addIssue({ code: "custom", message: "单选题只能有一个答案" });
    }
    if (question.type === "multiple_choice" && question.answer.length < 2) {
      context.addIssue({ code: "custom", message: "多选题至少设置两个正确选项" });
    }
    if (
      question.type === "true_false" &&
      (question.answer.length !== 1 || !["true", "false"].includes(question.answer[0]))
    ) {
      context.addIssue({ code: "custom", message: "判断题答案只能是 true 或 false" });
    }
    if (question.rubric && question.rubric.length > 0) {
      const rubricTotal = question.rubric.reduce((sum, item) => sum + item.score, 0);
      if (rubricTotal !== question.score) {
        context.addIssue({
          code: "custom",
          path: ["rubric"],
          message: `采分点分值之和（${rubricTotal}）必须等于本题分值（${question.score}）`,
        });
      }
    }
  });

export const quizStatusSchema = z.enum(["draft", "published", "closed"]);
export const difficultySchema = z.enum(["easy", "medium", "hard"]);

export const quizSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(2).max(120),
  courseName: z.string().trim().min(1).max(100),
  topic: z.string().trim().min(1).max(200),
  sourceContent: z.string().trim().min(10).max(30000),
  difficulty: difficultySchema,
  durationMinutes: z.number().int().min(1).max(120),
  status: quizStatusSchema,
  questions: z.array(questionSchema).min(1).max(20),
  createdAt: z.string(),
  updatedAt: z.string(),
  publishedAt: z.string().optional(),
  aiDiagnosis: classDiagnosisSchema.optional(),
  generationTrace: generationTraceSchema.optional(),
});

export const generateQuizRequestSchema = z
  .object({
    courseName: z.string().trim().min(1, "请填写课程名称").max(100),
    topic: z.string().trim().min(1, "请填写本节课主题").max(200),
    sourceContent: z.string().trim().min(10, "请至少输入 10 个字的课堂内容").max(30000),
    questionCount: z.number().int().min(3).max(10),
    questionTypes: z.array(questionTypeSchema).min(1, "请至少选择一种题型"),
    difficulty: difficultySchema,
    durationMinutes: z.number().int().min(1).max(120),
  })
  .superRefine((request, context) => {
    if (new Set(request.questionTypes).size !== request.questionTypes.length) {
      context.addIssue({ code: "custom", message: "题型不能重复" });
    }
  });

export const submissionSchema = z.object({
  id: z.string().min(1),
  quizId: z.string().min(1),
  studentName: z.string().trim().min(1).max(40),
  studentNo: z.string().trim().max(40).optional(),
  answers: z.record(z.string(), z.array(z.string().max(2000)).max(10)),
  answerDetails: z.record(z.string(), answerDetailSchema).optional(),
  score: z.number().int().nonnegative(),
  correctCount: z.number().int().nonnegative(),
  totalScore: z.number().int().positive(),
  submittedAt: z.string(),
  isLate: z.boolean(),
});

export const submitAnswersSchema = z.object({
  studentName: z.string().trim().min(1, "请填写姓名").max(40),
  studentNo: z.string().trim().max(40).optional(),
  answers: z.record(z.string(), z.array(z.string().max(2000)).max(10)),
});

export const quizUpdateSchema = z.object({
  title: z.string().trim().min(2).max(120),
  durationMinutes: z.number().int().min(1).max(120),
  questions: z.array(questionSchema).min(1).max(20),
});

export type QuestionType = z.infer<typeof questionTypeSchema>;
export type BloomLevel = z.infer<typeof bloomLevelSchema>;
export type RubricItem = z.infer<typeof rubricItemSchema>;
export type RubricDetail = z.infer<typeof rubricDetailSchema>;
export type ConfidenceLevel = z.infer<typeof confidenceLevelSchema>;
export type AnswerDetail = z.infer<typeof answerDetailSchema>;
export type CriticRevision = z.infer<typeof criticRevisionSchema>;
export type GenerationTrace = z.infer<typeof generationTraceSchema>;
export type ClassDiagnosis = z.infer<typeof classDiagnosisSchema>;
export type Question = z.infer<typeof questionSchema>;
export type Quiz = z.infer<typeof quizSchema>;
export type QuizStatus = z.infer<typeof quizStatusSchema>;
export type GenerateQuizRequest = z.infer<typeof generateQuizRequestSchema>;
export type Submission = z.infer<typeof submissionSchema>;
export type SubmitAnswers = z.infer<typeof submitAnswersSchema>;
export type QuizUpdate = z.infer<typeof quizUpdateSchema>;

export type PublicQuiz = Omit<Quiz, "questions" | "aiDiagnosis"> & {
  questions: Array<Omit<Question, "answer" | "explanation" | "rubric" | "criticNote">>;
};

export type QuestionResult = {
  questionId: string;
  earnedScore: number;
  isCorrect: boolean;
  studentAnswer: string[];
  correctAnswer: string[];
  explanation: string;
  aiFeedback?: string;
  rubricDetails?: RubricDetail[];
  confidence?: ConfidenceLevel;
  teacherReviewed?: boolean;
  teacherComment?: string;
};

export type GradeResult = {
  score: number;
  correctCount: number;
  totalScore: number;
  results: QuestionResult[];
};

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  single_choice: "单选题",
  multiple_choice: "多选题",
  true_false: "判断题",
  fill_blank: "填空题",
  short_answer: "简答题",
};

export const BLOOM_LEVEL_LABELS: Record<BloomLevel, string> = {
  remember: "记忆",
  understand: "理解",
  apply: "应用",
  analyze: "分析",
};

export const CONFIDENCE_LABELS: Record<ConfidenceLevel, string> = {
  high: "高置信度",
  medium: "中置信度",
  low: "待复核",
};

export const DIFFICULTY_LABELS = {
  easy: "基础",
  medium: "适中",
  hard: "进阶",
} as const;
