import { DateTime } from "luxon";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { title } from "@/components/primitives";
import { ThemeSwitch } from "@/components/theme-switch";
import { UserMenu } from "@/components/user-menu";
import { StatisticsDashboard } from "@/components/statistics-dashboard";

export const metadata = { title: "Statistics" };

export default async function StatisticsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const now = DateTime.utc();

  return (
    <>
      <div className="mb-10 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col items-start">
          <Link href="/" className="mb-3 inline-block text-small text-default-500 hover:text-foreground">← Task tracker</Link>
          <h1 className={title()}>Statistics</h1>
        </div>
        <div className="flex items-center gap-4">
          <UserMenu username={user.username} />
          <ThemeSwitch />
        </div>
      </div>
      <StatisticsDashboard initialYear={now.year} initialMonth={now.month} />
    </>
  );
}
