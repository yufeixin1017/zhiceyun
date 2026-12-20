import type { PublicQuiz, Quiz } from "./domain";

export function toPublicQuiz(quiz: Quiz): PublicQuiz {
  const { aiDiagnosis: _aiDiagnosis, ...safeQuiz } = quiz;
  return {
    ...safeQuiz,
    questions: quiz.questions.map(({
      answer: _answer,
      explanation: _explanation,
      rubric: _rubric,
      criticNote: _criticNote,
      ...question
    }) => question),
  };
}
