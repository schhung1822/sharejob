"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Briefcase01Icon, CheckmarkCircle02Icon, UserIcon, UserMultipleIcon } from "@hugeicons/core-free-icons";
import { toast } from "sonner";
import { ConfirmDialog, toastResult } from "@/components/dialogs";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { ACCOUNT_ROLES, ROLE_INFO, roleCopy, type AccountRole } from "@/lib/account-role";
import { cn } from "@/lib/utils";
import { chooseRoleAction } from "@/server/account/role-actions";

const ICONS = { CANDIDATE: UserIcon, EMPLOYER: Briefcase01Icon, COLLABORATOR: UserMultipleIcon } as const;

/**
 * Chọn vai trò lần đầu (cả ba vai trò), hoặc xác nhận vai trò sharejob.vn đã mở thêm (`adding`, chỉ các vai trò trong
 * `roles`). Người dùng tự đăng ký một vai trò, thêm hoặc đổi phải nhờ hỗ trợ nên có bước xác nhận.
 */
export function RoleChooser({
  suggested,
  roles = ACCOUNT_ROLES,
  adding = false,
  collaboratorOpen = false,
}: {
  suggested: AccountRole | null;
  /** Các vai trò được chọn ở lần này */
  roles?: readonly AccountRole[];
  /** Tài khoản đã có vai trò, đang thêm vai trò được mở */
  adding?: boolean;
  /** Chương trình cộng tác viên đang mở hay mới nhận đăng ký trước */
  collaboratorOpen?: boolean;
}) {
  const router = useRouter();
  const [adult, setAdult] = React.useState(false);
  const [confirming, setConfirming] = React.useState<AccountRole | null>(null);
  const [adultError, setAdultError] = React.useState(false);
  // Đúng 1 nút chính: vai trò được gợi ý, nếu không có thì ứng viên
  const primary = suggested && roles.includes(suggested) ? suggested : (roles[0] ?? "CANDIDATE");

  const ask = (role: AccountRole) => {
    // Nút không bị khoá để người dùng thấy lý do: thiếu ô xác nhận thì báo ngay tại ô đó
    if (role === "COLLABORATOR" && !adult) {
      setAdultError(true);
      return;
    }
    setConfirming(role);
  };

  /** Trả về false khi lỗi để hộp xác nhận giữ nguyên cho người dùng thử lại. */
  const choose = async (role: AccountRole): Promise<boolean> => {
    try {
      const r = await chooseRoleAction({ role, confirmAdult: role === "COLLABORATOR" ? adult : undefined });
      if (toastResult(r, adding ? "Đã thêm vai trò." : "Đã chọn vai trò.")) {
        router.push(r.data.redirectTo);
        router.refresh();
        return true;
      }
    } catch {
      toast.error("Không chọn được vai trò. Bạn thử lại nhé.");
    }
    return false;
  };

  return (
    <>
      <ul
        className={cn(
          "grid grid-cols-1 gap-4",
          roles.length >= 3
            ? "md:grid-cols-3"
            : roles.length === 2
              ? "mx-auto w-full max-w-3xl md:grid-cols-2"
              : "mx-auto w-full max-w-md",
        )}
      >
        {roles.map((role) => {
          const info = ROLE_INFO[role];
          const copy = roleCopy(role, { collaborator: collaboratorOpen });
          const needsAdult = role === "COLLABORATOR";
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
                ) : null}
              </div>
              <div className="flex flex-col gap-1">
                <h2 className="text-lg font-semibold">{info.label}</h2>
                <p className="text-sm text-pretty text-muted-foreground">{copy.summary}</p>
              </div>
              <ul className="flex flex-1 flex-col gap-2 text-sm">
                {copy.features.map((f) => (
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
                    {collaboratorOpen
                      ? "Chọn vai trò chưa tạo quyền nhận hoa hồng. Xem "
                      : "Đăng ký trước không tạo quyền nhận hoa hồng. Xem "}
                    <a href="/dieu-khoan" target="_blank" rel="noopener" className="underline underline-offset-2">
                      Điều khoản dịch vụ
                    </a>
                    {collaboratorOpen ? ", mục 2.4 và 4d." : ", mục 2.4."}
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
                disabled={confirming !== null}
                onClick={() => ask(role)}
              >
                {adding ? `Thêm vai trò ${info.label.toLowerCase()}` : `Chọn ${info.label}`}
              </Button>
            </li>
          );
        })}
      </ul>
      <ConfirmDialog
        open={confirming !== null}
        onOpenChange={(o) => {
          if (!o) setConfirming(null);
        }}
        title={`${adding ? "Thêm" : "Chọn"} vai trò ${confirming ? ROLE_INFO[confirming].label.toLowerCase() : ""}?`}
        description={
          adding
            ? "Tài khoản của bạn sẽ có thêm vai trò này, vai trò đang có vẫn giữ nguyên. Bạn chuyển khu trong menu tài khoản."
            : "Tài khoản của bạn sẽ có vai trò này. Muốn mở thêm hoặc đổi vai trò sau này, bạn cần liên hệ sharejob.vn để được hỗ trợ."
        }
        confirmLabel={adding ? "Xác nhận thêm" : "Xác nhận chọn"}
        destructive={false}
        onConfirm={() => (confirming ? choose(confirming) : false)}
      />
    </>
  );
}
