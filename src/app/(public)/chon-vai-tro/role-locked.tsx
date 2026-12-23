import Link from "next/link";
import { ArrowRight01Icon, LockIcon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { RoleChangeNote } from "@/components/role-change-note";
import { Button } from "@/components/ui/button";
import { ROLE_INFO, type AccountRole } from "@/lib/account-role";

/**
 * Tài khoản đã có vai trò mà vào trang chọn vai trò (hoặc vào khu của vai trò khác): không cho chọn thêm, chỉ giải thích
 * và dẫn về khu đang dùng. Muốn mở thêm hoặc đổi vai trò thì liên hệ sharejob.vn (`RoleChangeNote`).
 */
export function RoleLocked({ roles, wanted }: { roles: AccountRole[]; wanted: AccountRole | null }) {
  const names = roles.map((r) => ROLE_INFO[r].label.toLowerCase()).join(", ");
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-5 rounded-2xl border bg-card p-6 md:p-8">
      <span className="flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Icon icon={LockIcon} size={22} />
      </span>
      <div className="flex flex-col gap-2">
        <h1 className="text-xl font-semibold tracking-tight text-balance md:text-2xl">Tài khoản của bạn là {names}</h1>
        <p className="text-[15px] text-pretty text-muted-foreground">
          {wanted && !roles.includes(wanted)
            ? `${ROLE_INFO[wanted].areaLabel} chỉ dành cho tài khoản có vai trò ${ROLE_INFO[wanted].label.toLowerCase()}.`
            : "Bạn không tự thêm được vai trò khác vào tài khoản này."}
        </p>
        <RoleChangeNote className="text-[15px] text-pretty text-muted-foreground" />
      </div>
      <div className="flex flex-wrap gap-2">
        {roles.map((r, i) => (
          <Button key={r} asChild size="lg" variant={i === 0 ? "brand" : "outline"}>
            <Link href={ROLE_INFO[r].home} prefetch={false}>
              Vào {ROLE_INFO[r].areaLabel.toLowerCase()} <Icon icon={ArrowRight01Icon} />
            </Link>
          </Button>
        ))}
      </div>
    </div>
  );
}
