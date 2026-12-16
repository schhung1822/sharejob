import Link from "next/link";
import { ArrowRight01Icon, SmartPhone01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { Panel } from "@/components/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { decryptOptional, maskPhone } from "@/lib/crypto";
import { PHONE_VERIFY_PATH, phoneVerifyAppliesTo } from "@/lib/phone-verify";
import type { Viewer } from "@/server/auth/session";
import { loadPhoneAccountGate } from "@/server/verification/account";

/**
 * Thẻ "Số điện thoại" ở trang Tài khoản. Chỉ hiện khi bước xác minh đang mở cho người này, hoặc khi tài khoản đã có số đã
 * xác minh (để còn xem và gỡ được). Tắt tính năng thì người chưa xác minh không thấy gì.
 */
export async function PhonePanel({ viewer }: { viewer: Viewer }) {
  const [gate, user] = await Promise.all([
    loadPhoneAccountGate(),
    db.user.findUnique({ where: { id: viewer.id }, select: { phoneVerifiedAt: true, verifiedPhoneEnc: true } }),
  ]);
  const phone = decryptOptional(user?.verifiedPhoneEnc);
  const verified = Boolean(user?.phoneVerifiedAt && phone);
  const eligible = Boolean(viewer.admin) || viewer.roles.some(phoneVerifyAppliesTo);
  if (!verified && !(gate.open && eligible)) return null;

  return (
    <Panel
      title="Xác minh số điện thoại"
      actions={
        <Button asChild variant="ghost" size="sm" className="max-md:h-10">
          <Link href={PHONE_VERIFY_PATH}>
            {verified ? "Quản lý" : "Xác minh"} <Icon icon={ArrowRight01Icon} />
          </Link>
        </Button>
      }
    >
      {verified && phone ? (
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <Icon icon={SmartPhone01Icon} className="text-muted-foreground" />
          <span className="font-mono font-medium">{maskPhone(phone)}</span>
          <Badge variant="secondary" className="h-6 bg-success/15 px-2.5 text-success-foreground">
            Đã xác minh
          </Badge>
        </p>
      ) : (
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <Icon icon={SmartPhone01Icon} className="mt-0.5" />
          Chưa xác minh. Mã gửi qua Zalo, bước này không bắt buộc.
        </p>
      )}
    </Panel>
  );
}
