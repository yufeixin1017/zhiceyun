"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

export function AutoRefreshWatcher({
  quizId,
  initialCount,
}: {
  quizId: string;
  initialCount: number;
}) {
  const router = useRouter();
  const countRef = useRef(initialCount);

  useEffect(() => {
    countRef.current = initialCount;
  }, [initialCount]);

  useEffect(() => {
    const check = async () => {
      try {
        const response = await fetch(`/api/quizzes/${quizId}/live?mode=json&_t=${Date.now()}`, {
          cache: "no-store",
        });
        if (!response.ok) return;
        const data = (await response.json()) as { count?: number };
        if (typeof data.count === "number" && data.count !== countRef.current) {
          countRef.current = data.count;
          router.refresh();
        }
      } catch {
        // 静默忽略网络抖动
      }
    };

    const timer = window.setInterval(() => {
      void check();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [quizId, router]);

  return null;
}
