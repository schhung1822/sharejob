"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Briefcase01Icon, CheckmarkCircle02Icon, UserIcon, UserMultipleIcon } from "@hugeicons/core-free-icons";
import { toast } from "sonner";
import { toastResult } from "@/components/dialogs";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { ACCOUNT_ROLES, ROLE_INFO, type AccountRole } from "@/lib/account-role";
import { cn } from "@/lib/utils";
import { chooseRoleAction } from "@/server/account/role-actions";

const ICONS = { CANDIDATE: UserIcon, EMPLOYER: Briefcase01Icon, COLLABORATOR: UserMultipleIcon } as const;

export function RoleChooser({ owned, suggested }: { owned: AccountRole[]; suggested: AccountRole | null }) {
  const router = useRouter();
  const [adult, setAdult] = React.useState(false);
  const [pending, setPending] = React.useState<AccountRole | null>(null);
  const [adultError, setAdultError] = React.useState(false);
  // Đúng 1 nút chính: vai trò được gợi ý, nếu không có thì ứng viên
  const primary = suggested ?? "CANDIDATE";

  const choose = async (role: AccountRole) => {
    // Nút không bị khoá để người dùng thấy lý do: thiếu ô xác nhận thì báo ngay tại ô đó
    if (role === "COLLABORATOR" && !owned.includes(role) && !adult) {
      setAdultError(true);
      return;
    }
    setPending(role);
    try {
      const r = await chooseRoleAction({ role, confirmAdult: role === "COLLABORATOR" ? adult : undefined });
      if (toastResult(r, owned.includes(role) ? "Đã chuyển khu." : "Đã thêm vai trò.")) {
        router.push(r.data.redirectTo);
        router.refresh();
        return;
      }
    } catch {
      toast.error("Không chọn được vai trò. Bạn thử lại nhé.");
    }
    setPending(null);
  };

  return (
    <ul className="grid grid-cols-1 gap-4 md:grid-cols-3">
      {ACCOUNT_ROLES.map((role) => {
        const info = ROLE_INFO[role];
        const has = owned.includes(role);
        const needsAdult = role === "COLLABORATOR" && !has;
        return (
          <li
            key={role}
            className={cn(
              "flex flex-col gap-4 rounded-2xl border bg-card p-5",
              role === suggested && "border-primary ring-2 ring-primary/25 max-md:order-first",
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Icon icon={ICONS[role]} size={22} />
              </span>
              {role === suggested ? (
                <span className="rounded-4xl bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
                  Gợi ý cho bạn
                </span>
              ) : has ? (
                <span className="rounded-4xl bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                  Đã có
                </span>
              ) : null}
            </div>
            <div className="flex flex-col gap-1">
              <h2 className="text-lg font-semibold">{info.label}</h2>
              <p className="text-sm text-pretty text-muted-foreground">{info.summary}</p>
            </div>
            <ul className="flex flex-1 flex-col gap-2 text-sm">
              {info.features.map((f) => (
                <li key={f} className="flex items-start gap-2">
                  <Icon icon={CheckmarkCircle02Icon} className="mt-0.5 shrink-0 text-primary" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
            {needsAdult ? (
              <div className="flex flex-col gap-1">
                <Label htmlFor="confirm-adult" className="flex items-start gap-2 py-2 text-sm font-normal">
                  <Checkbox
                    id="confirm-adult"
                    checked={adult}
                    aria-invalid={adultError && !adult ? true : undefined}
                    aria-describedby={adultError && !adult ? "confirm-adult-error" : undefined}
                    onCheckedChange={(v) => {
                      setAdult(v === true);
                      if (v === true) setAdultError(false);
                    }}
                  />
                  Tôi xác nhận mình đã đủ 18 tuổi.
                </Label>
                <p className="text-xs text-muted-foreground">
                  Đăng ký trước không tạo quyền nhận hoa hồng. Xem{" "}
                  <a href="/dieu-khoan" target="_blank" rel="noopener" className="underline underline-offset-2">
                    Điều khoản dịch vụ
                  </a>
                  , mục 2.4.
                </p>
                {adultError && !adult ? (
                  <p id="confirm-adult-error" role="alert" className="text-sm text-destructive">
                    Bạn cần xác nhận đủ 18 tuổi để đăng ký cộng tác viên.
                  </p>
                ) : null}
              </div>
            ) : null}
            <Button
              size="lg"
              variant={role === primary ? "brand" : "outline"}
              disabled={pending !== null}
              onClick={() => choose(role)}
            >
              {pending === role ? "Đang chuyển..." : has ? `Vào khu ${info.label.toLowerCase()}` : `Chọn ${info.label}`}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
