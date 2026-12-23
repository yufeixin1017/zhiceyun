import type { Metadata } from "next";
import { CheckCircle2, ShieldAlert, X } from "lucide-react";
import { notFound } from "next/navigation";
import { Logo } from "@/components/logo";
import { RichText } from "@/components/rich-text";
import { StudentTutor } from "@/components/student-tutor";
import { CONFIDENCE_LABELS, QUESTION_TYPE_LABELS } from "@/lib/domain";
import { gradeSubmission } from "@/lib/scoring";
import { getQuiz, getSubmission } from "@/lib/store";
import { getAnswerLabel, getStudentAnswerLabel } from "@/lib/utils";

export const metadata: Metadata = { title: "测验成绩与解析" };
export const dynamic = "force-dynamic";

export default async function SubmissionResultPage({ params }: { params: Promise<{ id: string; submissionId: string }> }) {
  const { id, submissionId } = await params;
  const [quiz, submission] = await Promise.all([getQuiz(id), getSubmission(id, submissionId)]);
  if (!quiz || !submission) notFound();
  const fallbackGrade = gradeSubmission(quiz.questions, submission.answers);

  return (
    <main className="student-shell">
      <div className="student-brand"><Logo /><span className="student-brand-note">{quiz.courseName}</span></div>
      <section className="card score-hero">
        <div className="score-check"><CheckCircle2 size={29} /></div>
        <h1>提交成功，{submission.studentName}</h1>
        <p>{quiz.title}</p>
        <div className="score-number">{submission.score}<small> / {submission.totalScore} 分</small></div>
        <div className="score-summary">
          <span>达标<strong>{submission.correctCount} / {quiz.questions.length}</strong></span>
          <span>得分率<strong>{Math.round((submission.score / submission.totalScore) * 100)}%</strong></span>
        </div>
      </section>
      <div className="page-heading" style={{ marginTop: 28 }}>
        <div>
          <h1 style={{ fontSize: 21 }}>逐题回顾</h1>
          <p>对照正确答案与解析，遇到疑问可展开向 AI 追问。</p>
        </div>
        <span className="badge badge-published"><CheckCircle2 size={14} />已完成</span>
      </div>

      {quiz.questions.map((question, index) => {
        const stored = submission.answerDetails?.[question.id];
        const fallback = fallbackGrade.results.find((item) => item.questionId === question.id)!;
        const earnedScore = stored ? stored.earnedScore : fallback.earnedScore;
        const isCorrect = stored ? stored.isCorrect : fallback.isCorrect;
        const studentAnswer = submission.answers[question.id] ?? [];

        return (
          <article className={`card result-question ${isCorrect ? "correct" : "incorrect"}`} key={question.id}>
            <div className="student-question-head">
              <span className="question-number">{index + 1}</span>
              <span className="badge badge-type">{QUESTION_TYPE_LABELS[question.type]}</span>
              {stored?.teacherReviewed && <span className="badge badge-published">教师已复核</span>}
              {stored?.confidence === "low" && !stored.teacherReviewed && (
                <span className="badge badge-late"><ShieldAlert size={12} />{CONFIDENCE_LABELS.low}</span>
              )}
              <span className={`result-status ${isCorrect ? "correct" : "incorrect"}`}>
                {isCorrect ? <CheckCircle2 size={14} /> : <X size={14} />}
                {earnedScore} / {question.score} 分
              </span>
            </div>

            <div className="student-question-stem"><RichText text={question.stem} /></div>

            {question.options.length > 0 && (
              <div className="result-option-list">
                {question.options.map((opt) => {
                  const isAnswer = question.answer.includes(opt.id);
                  const isPicked = studentAnswer.includes(opt.id);
                  const itemClass = isAnswer
                    ? "result-option-item is-correct"
                    : isPicked
                      ? "result-option-item is-wrong-picked"
                      : "result-option-item";
                  return (
                    <div className={itemClass} key={opt.id}>
                      <span className="result-option-id">{opt.id}</span>
                      <div className="result-option-text"><RichText text={opt.text} inline /></div>
                      <div className="result-option-tags">
                        {isAnswer && <span className="badge badge-published">正确答案</span>}
                        {isPicked && (
                          <span className={`badge ${isAnswer ? "badge-type" : "badge-danger"}`}>
                            {isAnswer ? "你的选择" : "你的选择（错误）"}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="result-answer-grid">
              <div className="result-answer">
                <span>你的答案</span>
                <RichText text={getStudentAnswerLabel(question.type, studentAnswer)} />
              </div>
              <div className="result-answer">
                <span>{question.type === "short_answer" ? "参考答案" : "正确答案"}</span>
                <RichText text={getAnswerLabel(question.type, question.answer)} />
              </div>
            </div>

            {stored?.rubricDetails && stored.rubricDetails.length > 0 && (
              <div className="rubric-detail-list" style={{ marginTop: 12 }}>
                {stored.rubricDetails.map((item, idx) => (
                  <div className={`rubric-detail-item ${item.met ? "met" : "missed"}`} key={idx}>
                    <div>
                      <strong><RichText text={item.point} inline /></strong>
                      <p><RichText text={item.comment} inline /></p>
                    </div>
                    <span className="rubric-score-pill">{item.earnedScore} / {item.maxScore}</span>
                  </div>
                ))}
              </div>
            )}

            {stored?.aiFeedback && (
              <div className="ai-feedback-box">
                <strong>AI 评分反馈：</strong>{stored.aiFeedback}
              </div>
            )}
            {stored?.teacherComment && (
              <div className="ai-feedback-box teacher">
                <strong>教师复核评语：</strong>{stored.teacherComment}
              </div>
            )}

            <div className="explanation">
              <strong>解析 · {question.knowledgePoint}</strong>
              <RichText text={question.explanation} />
            </div>

            <StudentTutor
              quizId={quiz.id}
              submissionId={submission.id}
              questionId={question.id}
              isCorrect={isCorrect}
            />
          </article>
        );
      })}
      <div className="completion-note"><CheckCircle2 size={16} /><span>本次作答已完成。</span></div>
    </main>
  );
}
