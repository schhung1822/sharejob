import Link from "next/link";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { Panel } from "@/components/page";
import { RoleChangeNote } from "@/components/role-change-note";
import { Button } from "@/components/ui/button";
import { ACCOUNT_ROLES, ROLE_INFO, chooseRoleHref, type AccountRole } from "@/lib/account-role";
import { SURVEY_PATH } from "@/lib/survey";

/**
 * Vai trò của tài khoản và lối vào từng khu. Người dùng tự đăng ký một vai trò: không có nút tự thêm; chỉ khi sharejob.vn
 * đã mở thêm một vai trò (`pending`) mới có dòng mời xác nhận. Muốn mở thêm hoặc đổi thì liên hệ hỗ trợ.
 */
export function RolesPanel({
  roles,
  pending,
  isAdmin,
}: {
  roles: AccountRole[];
  pending: AccountRole[];
  isAdmin: boolean;
}) {
  const shown = isAdmin ? ACCOUNT_ROLES : roles;
  return (
    <Panel title="Vai trò" description={isAdmin ? "Quản trị viên xem được mọi khu." : undefined}>
      {shown.length ? (
        <ul className="flex flex-col divide-y">
          {shown.map((r) => (
            <li key={r} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
              <span className="text-sm font-medium">{ROLE_INFO[r].label}</span>
              <div className="flex items-center gap-1.5">
                <Button asChild variant="ghost" size="sm" className="max-md:h-10">
                  <Link
                    href={SURVEY_PATH[r]}
                    prefetch={false}
                    aria-label={`Khảo sát của vai trò ${ROLE_INFO[r].label.toLowerCase()}`}
                  >
                    Khảo sát
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm" className="max-md:h-10">
                  <Link
                    href={ROLE_INFO[r].home}
                    prefetch={false}
                    aria-label={`Vào khu ${ROLE_INFO[r].label.toLowerCase()}`}
                  >
                    Vào khu <Icon icon={ArrowRight01Icon} />
                  </Link>
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Bạn chưa chọn vai trò nào.</p>
      )}
      {!isAdmin && pending.length ? (
        <ul className="mt-3 flex flex-col gap-2 border-t pt-3" aria-label="Vai trò được mở thêm">
          {pending.map((r) => (
            <li
              key={r}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/5 px-3 py-2.5"
            >
              <span className="text-sm">
                Bạn được mở thêm vai trò <span className="font-medium">{ROLE_INFO[r].label.toLowerCase()}</span>.
              </span>
              <Button asChild variant="outline" size="sm" className="max-md:h-10">
                <Link
                  href={chooseRoleHref(r)}
                  prefetch={false}
                  aria-label={`Thêm vai trò ${ROLE_INFO[r].label.toLowerCase()}`}
                >
                  Thêm vai trò <Icon icon={ArrowRight01Icon} />
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {isAdmin ? null : <RoleChangeNote className="mt-3 border-t pt-3 text-xs text-pretty text-muted-foreground" />}
    </Panel>
  );
}
