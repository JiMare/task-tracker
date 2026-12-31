import { redirect } from "next/navigation";
import { LoginModal } from "@/components/login-modal";
import { ThemeSwitch } from "@/components/theme-switch";
import { title } from "@/components/primitives";
import { getCurrentUser } from "@/lib/auth";

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/");

  return (
    <>
      <div className="mb-10 flex justify-between">
        <span className={title()}>Task tracker</span>
        <ThemeSwitch />
      </div>
      <LoginModal />
    </>
  );
}
