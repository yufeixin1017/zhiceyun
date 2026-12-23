import type { QuestionType } from "./domain";

const APP_TIME_ZONE = "Asia/Shanghai";

export function getBeijingGreeting(now: Date = new Date()): string {
  const hourText = new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    hourCycle: "h23",
    timeZone: APP_TIME_ZONE,
  }).formatToParts(now).find((part) => part.type === "hour")?.value ?? "0";
  const hour = Number(hourText);
  if (hour >= 5 && hour < 12) return "上午好";
  if (hour >= 12 && hour < 14) return "中午好";
  if (hour >= 14 && hour < 18) return "下午好";
  return "晚上好";
}

export function formatDate(date: string): string {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: APP_TIME_ZONE,
  }).format(new Date(date));
}

export function formatDateTime(date: string): string {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    timeZone: APP_TIME_ZONE,
  }).format(new Date(date));
}

export function getAnswerLabel(type: QuestionType, answer: string[]): string {
  if (type === "true_false") return answer[0] === "true" ? "正确" : "错误";
  if (type === "fill_blank") return answer.join(" / ");
  if (type === "short_answer") return answer.join("\n");
  return answer.join("、");
}

export function getStudentAnswerLabel(type: QuestionType, answer: string[]): string {
  if (!answer.length) return "未作答";
  return getAnswerLabel(type, answer);
}

export function toPlainPreview(text: string, maxLength = 42): string {
  const cleaned = text
    .replace(/```[a-zA-Z0-9_+#-]*\n?([\s\S]*?)```/g, " $1 ")
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/\$\$([\s\S]+?)\$\$/g, "$1")
    .replace(/\$([^$\n]+?)\$/g, "$1")
    .replace(/\\\(([\s\S]+?)\\\)|\\\[([\s\S]+?)\\\]/g, "$1$2")
    .replace(/\*\*([^*]+?)\*\*/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length <= maxLength) return cleaned;
  return `${cleaned.slice(0, maxLength).trimEnd()}…`;
}

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}
