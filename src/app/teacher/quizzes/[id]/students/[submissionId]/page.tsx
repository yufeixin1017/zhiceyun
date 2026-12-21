import type { Metadata } from "next";
import { ArrowLeft, CheckCircle2, ChevronRight, ClipboardCheck, Clock3, Target, X } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { RichText } from "@/components/rich-text";
import { TeacherReviewPanel } from "@/components/teacher-review-panel";
import { QUESTION_TYPE_LABELS } from "@/lib/domain";
import { gradeSubmission } from "@/lib/scoring";
import { getTeacherQuiz, getSubmission } from "@/lib/store";
import { requireTeacher } from "@/lib/auth";
import { formatDate, getAnswerLabel, getStudentAnswerLabel } from "@/lib/utils";

export const metadata: Metadata = { title: "学生逐题作答详情" };
export const dynamic = "force-dynamic";

export default async function StudentSubmissionPage({ params }: {
  params: Promise<{ id: string; submissionId: string }>;
}) {
  const { id, submissionId } = await params;
  const teacher = await requireTeacher(`/teacher/quizzes/${id}/students/${submissionId}`);
  const [quiz, submission] = await Promise.all([getTeacherQuiz(id, teacher.id), getSubmission(id, submissionId)]);
  if (!quiz || !submission) notFound();
  const grade = gradeSubmission(quiz.questions, submission.answers);
  const scoreRate = Math.round((submission.score / submission.totalScore) * 100);

  return (
    <>
      <AppHeader />
      <main className="page-container">
        <div className="breadcrumb"><Link href="/teacher">测验工作台</Link><ChevronRight size={13} /><Link href={`/teacher/quizzes/${quiz.id}`}>测验结果</Link><ChevronRight size={13} /><span>学生作答</span></div>
        <div className="page-heading">
          <div>
            <div style={{ display: "flex", gap: 9, alignItems: "center", marginBottom: 9 }}>
              <span className="badge badge-type">{submission.studentName}</span>
              {submission.studentNo && <span className="badge badge-ai">{submission.studentNo}</span>}
            </div>
            <h1>学生逐题作答</h1>
            <p>{quiz.title} · {quiz.courseName}</p>
          </div>
          <Link href={`/teacher/quizzes/${quiz.id}`} className="btn btn-secondary"><ArrowLeft size={16} />返回班级统计</Link>
        </div>

        <section className="stats-grid" aria-label="学生成绩概览">
          <div className="card stat-card"><div className="stat-card-icon"><ClipboardCheck size={21} /></div><div><div className="stat-card-label">总得分</div><div className="stat-card-value">{submission.score}<small>/ {submission.totalScore}</small></div></div></div>
          <div className="card stat-card"><div className="stat-card-icon green"><CheckCircle2 size={21} /></div><div><div className="stat-card-label">达标题数</div><div className="stat-card-value">{submission.correctCount}<small>/ {quiz.questions.length}</small></div></div></div>
          <div className="card stat-card"><div className="stat-card-icon orange"><Target size={21} /></div><div><div className="stat-card-label">得分率</div><div className="stat-card-value">{scoreRate}<small>%</small></div></div></div>
          <div className="card stat-card"><div className="stat-card-icon green"><Clock3 size={21} /></div><div><div className="stat-card-label">提交时间</div><div style={{ fontSize: 14, fontWeight: 650 }}>{formatDate(submission.submittedAt)}</div></div></div>
        </section>

        <div className="panel-header"><div><h2>逐题答案、AI 评分与人工复核</h2><p>简答题展示评分要点与置信度，支持教师改分并即时重算总分</p></div></div>
        {quiz.questions.map((question, index) => {
          const fallback = grade.results.find((item) => item.questionId === question.id)!;
          const stored = submission.answerDetails?.[question.id];
          const detail = stored ?? { earnedScore: fallback.earnedScore, isCorrect: fallback.isCorrect };
          const studentAnswer = submission.answers[question.id] ?? [];
          return (
            <article className={`card result-question ${detail.isCorrect ? "correct" : "incorrect"}`} key={question.id}>
              <div className="student-question-head">
                <span className="question-number">{index + 1}</span>
                <span className="badge badge-type">{QUESTION_TYPE_LABELS[question.type]}</span>
                <Link className="question-link" href={`/teacher/quizzes/${quiz.id}/questions/${question.id}?from=student&submissionId=${submission.id}`}>查看全班作答</Link>
                <span className={`result-status ${detail.isCorrect ? "correct" : "incorrect"}`}>
                  {detail.isCorrect ? <CheckCircle2 size={14} /> : <X size={14} />}
                  {detail.earnedScore} / {question.score} 分
                </span>
              </div>
              <div className="analysis-question-stem"><RichText text={question.stem} /></div>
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
                              {isAnswer ? "学生所选" : "学生所选（错误）"}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              <div className="result-answer-grid">
                <div className="result-answer"><span>学生答案</span><RichText text={getStudentAnswerLabel(question.type, studentAnswer)} /></div>
                <div className="result-answer"><span>{question.type === "short_answer" ? "参考答案" : "正确答案"}</span><RichText text={getAnswerLabel(question.type, question.answer)} /></div>
              </div>
              {(question.type === "short_answer" || stored?.rubricDetails?.length || stored?.teacherReviewed) && (
                <TeacherReviewPanel
                  quizId={quiz.id}
                  submissionId={submission.id}
                  questionId={question.id}
                  maxScore={question.score}
                  detail={detail}
                />
              )}
              <div className="explanation"><strong>解析 · {question.knowledgePoint}</strong><RichText text={question.explanation} /></div>
            </article>
          );
        })}
      </main>
    </>
  );
}
