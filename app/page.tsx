import { subtitle, title } from "@/components/primitives";
import { ThemeSwitch } from "@/components/theme-switch";
import { TaskTable } from "@/components/task-table";
import { HistoryTable } from "@/components/history-table";
import { UserMenu } from "@/components/user-menu";
import { getCurrentUser } from "@/lib/auth";
import { redirect } from "next/navigation";

export default async function Home() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-10">
        <h1 className={title()}>Task tracker</h1>
        <div className="flex items-center gap-4">
          <UserMenu username={user.username} />
          <ThemeSwitch />
        </div>
      </div>
      <TaskTable />
      <h2 className={subtitle()}>Tasks history</h2>
      <HistoryTable />
    </>
  );
}
