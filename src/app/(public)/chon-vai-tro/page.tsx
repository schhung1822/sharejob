import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { roleForPath, roleFromSlug } from "@/lib/account-role";
import { RESUME_COOKIE, safeResumePath } from "@/lib/resume-path";
import { requireUser } from "@/server/auth/session";
import { RoleChooser } from "./role-chooser";
import { RoleLocked } from "./role-locked";

export const metadata = { title: "Chọn vai trò", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function ChooseRolePage({ searchParams }: { searchParams: Promise<{ "vai-tro"?: string }> }) {
  const viewer = await requireUser();
  const wanted = roleFromSlug((await searchParams)["vai-tro"]);
  // Quản trị viên xem được mọi khu, không phải chọn vai trò
  if (viewer.admin && !wanted) redirect("/admin");
  const resume = safeResumePath((await cookies()).get(RESUME_COOKIE)?.value);
  const suggested = wanted ?? (resume ? roleForPath(resume) : null);

  // Mỗi tài khoản một vai trò: đã có rồi thì không cho chọn nữa, muốn đổi phải liên hệ quản trị viên
  if (viewer.roles.length > 0)
    return (
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 pt-10 pb-16 md:pt-16">
        <RoleLocked roles={viewer.roles} wanted={wanted} />
      </div>
    );

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 pt-10 pb-16 md:pt-16">
      <header className="flex flex-col items-center gap-2 text-center">
        <h1 className="text-2xl font-semibold tracking-tight text-balance md:text-3xl">
          Bạn dùng sharejob.vn để làm gì?
        </h1>
        <p className="max-w-xl text-[15px] text-pretty text-muted-foreground">
          Mỗi vai trò có một khu riêng và mỗi tài khoản chỉ có một vai trò. Bạn chọn đúng vai trò của mình nhé. Muốn đổi
          sau này, bạn cần liên hệ quản trị viên.
        </p>
      </header>
      <RoleChooser suggested={suggested} />
    </div>
  );
}
