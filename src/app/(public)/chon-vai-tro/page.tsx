import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ROLE_INFO, roleForPath, roleFromSlug } from "@/lib/account-role";
import { RESUME_COOKIE, safeResumePath } from "@/lib/resume-path";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/server/auth/session";
import { loadCollaboratorGate } from "@/server/collaborator/gate";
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
  const collaboratorOpen = (await loadCollaboratorGate()).open;

  // sharejob.vn đã mở thêm vai trò cho tài khoản này: chính người dùng xác nhận ở đây thì vai trò mới có hiệu lực
  const pending = viewer.pendingRoles;
  if (viewer.roles.length > 0 && pending.length > 0) {
    const have = viewer.roles.map((r) => ROLE_INFO[r].label.toLowerCase()).join(", ");
    const names = pending.map((r) => ROLE_INFO[r].label.toLowerCase()).join(", ");
    return (
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 pt-10 pb-16 md:pt-16">
        <header className="flex flex-col items-center gap-2 text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-balance md:text-3xl">
            Tài khoản của bạn được mở thêm vai trò
          </h1>
          <p className="max-w-xl text-[15px] text-pretty text-muted-foreground">
            Theo yêu cầu của bạn, sharejob.vn đã mở thêm vai trò {names}. Bạn xác nhận thì tài khoản có thêm khu mới,
            vai trò {have} đang có vẫn giữ nguyên. Chưa cần thì bạn bấm Để sau, quay lại trang này lúc khác.
          </p>
          {wanted && !pending.includes(wanted) && !viewer.roles.includes(wanted) ? (
            <p role="note" className="max-w-xl text-sm text-pretty text-muted-foreground">
              {ROLE_INFO[wanted].areaLabel} chưa được mở cho tài khoản này.
            </p>
          ) : null}
        </header>
        <RoleChooser
          suggested={wanted && pending.includes(wanted) ? wanted : null}
          roles={pending}
          adding
          collaboratorOpen={collaboratorOpen}
        />
        <div className="flex justify-center">
          <Button asChild variant="ghost" size="lg">
            <Link href={ROLE_INFO[viewer.roles[0]].home} prefetch={false}>
              Để sau, về {ROLE_INFO[viewer.roles[0]].areaLabel.toLowerCase()}
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  // Tự đăng ký một vai trò: đã có rồi thì không chọn thêm được, muốn mở thêm hoặc đổi phải liên hệ sharejob.vn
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
          Mỗi vai trò có một khu riêng và mỗi tài khoản tự đăng ký một vai trò. Bạn chọn đúng vai trò của mình nhé. Muốn
          mở thêm hoặc đổi vai trò sau này, bạn cần liên hệ sharejob.vn để được hỗ trợ.
        </p>
      </header>
      <RoleChooser suggested={suggested} collaboratorOpen={collaboratorOpen} />
    </div>
  );
}
