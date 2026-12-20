"use client";

import { useState } from "react";
import { Loader2, Send, Sparkles, UserRound } from "lucide-react";
import { RichText } from "./rich-text";

type Msg = { role: "user" | "assistant"; content: string };

const QUICK_PROMPTS = [
  "为什么我这题错了？",
  "结合讲义用生活例子解释一下",
  "这道题最容易踩的坑是什么？",
];

export function StudentTutor({
  quizId,
  submissionId,
  questionId,
  isCorrect,
}: {
  quizId: string;
  submissionId: string;
  questionId: string;
  isCorrect: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState("");

  async function ask(text: string) {
    const trimmed = text.trim();
    if (!trimmed || streaming) return;
    if (messages.filter((m) => m.role === "user").length >= 6) {
      setError("本题最多支持 6 轮追问，请回顾上方讲解内容。");
      return;
    }

    setError("");
    const nextHistory: Msg[] = [...messages, { role: "user", content: trimmed }];
    setMessages([...nextHistory, { role: "assistant", content: "" }]);
    setInput("");
    setStreaming(true);

    try {
      const response = await fetch(`/api/public/quizzes/${quizId}/submissions/${submissionId}/tutor`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId, messages: nextHistory }),
      });

      if (!response.ok || !response.body) {
        const err = (await response.json().catch(() => ({}))) as { message?: string };
        throw new Error(err.message || `请求失败（HTTP ${response.status}）`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";
        for (const block of events) {
          const line = block.split("\n").find((item) => item.startsWith("data:"));
          if (!line) continue;
          try {
            const payload = JSON.parse(line.slice(5).trim()) as {
              type: "token" | "done" | "error";
              delta?: string;
              message?: string;
            };
            if (payload.type === "token" && payload.delta) {
              setMessages((current) => {
                const updated = [...current];
                const last = updated[updated.length - 1];
                if (last?.role === "assistant") {
                  updated[updated.length - 1] = { role: "assistant", content: last.content + payload.delta };
                }
                return updated;
              });
            } else if (payload.type === "error") {
              throw new Error(payload.message || "AI 导师暂时不可用");
            }
          } catch (inner) {
            if (inner instanceof Error && inner.message && !inner.message.includes("JSON")) {
              throw inner;
            }
          }
        }
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "AI 导师暂时不可用");
      setMessages((current) => {
        const last = current[current.length - 1];
        return last?.role === "assistant" && !last.content ? current.slice(0, -1) : current;
      });
    } finally {
      setStreaming(false);
    }
  }

  return (
    <div className="tutor-wrapper">
      <button
        type="button"
        className={`btn btn-sm ${open ? "btn-primary" : "btn-secondary"}`}
        onClick={() => setOpen((v) => !v)}
      >
        <Sparkles size={14} />
        {open ? "收起 AI 错题导师" : isCorrect ? "向 AI 导师拓展追问" : "向 AI 导师追问这题"}
      </button>

      {open && (
        <div className="tutor-card">
          <div className="tutor-chips">
            {QUICK_PROMPTS.map((chip) => (
              <button
                key={chip}
                type="button"
                className="tutor-chip"
                disabled={streaming}
                onClick={() => void ask(chip)}
              >
                {chip}
              </button>
            ))}
          </div>

          {messages.length > 0 && (
            <div className="tutor-messages">
              {messages.map((msg, idx) => (
                <div className={`tutor-msg ${msg.role}`} key={idx}>
                  <div className="tutor-msg-avatar">
                    {msg.role === "user" ? <UserRound size={13} /> : <Sparkles size={13} />}
                  </div>
                  <div className="tutor-msg-body">
                    {msg.content ? (
                      <RichText text={msg.content} />
                    ) : (
                      <span className="soft"><Loader2 size={13} className="spin" style={{ verticalAlign: "middle", marginRight: 5 }} />思考中…</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {error && <div className="error-box" style={{ margin: "8px 0", padding: "8px 12px", fontSize: 12 }}>{error}</div>}

          <form
            className="tutor-input-row"
            onSubmit={(e) => {
              e.preventDefault();
              void ask(input);
            }}
          >
            <input
              className="input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="输入你想追问的问题（最多 6 轮）…"
              maxLength={400}
              disabled={streaming}
            />
            <button type="submit" className="btn btn-primary btn-sm" disabled={streaming || !input.trim()}>
              {streaming ? <Loader2 size={14} className="spin" /> : <Send size={14} />}
              发送
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
