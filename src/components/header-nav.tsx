"use client";

import { LayoutDashboard } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function HeaderNav() {
  const pathname = usePathname() || "";
  const isDashboard = pathname === "/teacher" || pathname.startsWith("/teacher/quizzes");

  return (
    <Link href="/teacher" className={isDashboard ? "active" : ""}>
      <LayoutDashboard size={16} />
      <span>测验工作台</span>
    </Link>
  );
}
