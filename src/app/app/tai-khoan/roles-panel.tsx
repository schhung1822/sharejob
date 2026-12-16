import Link from "next/link";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { Panel } from "@/components/page";
import { RoleChangeNote } from "@/components/role-change-note";
import { Button } from "@/components/ui/button";
import { ACCOUNT_ROLES, ROLE_INFO, type AccountRole } from "@/lib/account-role";
import { SURVEY_PATH } from "@/lib/survey";

/** Vai trò của tài khoản và lối vào từng khu. Mỗi tài khoản một vai trò: không có nút thêm, muốn đổi thì liên hệ quản trị viên. */
export function RolesPanel({ roles, isAdmin }: { roles: AccountRole[]; isAdmin: boolean }) {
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
      {isAdmin ? null : <RoleChangeNote className="mt-3 border-t pt-3 text-xs text-pretty text-muted-foreground" />}
    </Panel>
  );
}
