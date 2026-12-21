import { UserRound } from "lucide-react";
import { getCurrentTeacher } from "@/lib/auth";
import { HeaderNav } from "./header-nav";
import { Logo } from "./logo";
import { LogoutButton } from "./logout-button";

export async function AppHeader() {
  const teacher = await getCurrentTeacher();
  return (
    <header className="app-header">
      <div className="container app-header-inner">
        <div style={{ display: "flex", alignItems: "center" }}>
          <Logo href="/teacher" />
          <span className="header-product-tag">高校课堂 · AI 随堂测验</span>
        </div>
        <nav aria-label="教师端导航">
          <HeaderNav />
          {teacher && <span className="nav-user" title={teacher.phone}><UserRound size={15} /><span>{teacher.name}</span></span>}
          <LogoutButton />
        </nav>
      </div>
    </header>
  );
}
