import Link from "next/link";
import { requireUser } from "@/server/auth/session";
import { db } from "@/lib/db";
import { PageHeader, Panel } from "@/components/page";
import { formatDateTime } from "@/lib/format";
import { NotificationPrefs } from "./prefs";

export const metadata = { title: "Thông báo" };
export const dynamic = "force-dynamic";

const TYPE_LABEL: Record<string, string> = {
  MARKETING_EMAIL: "Email giới thiệu",
  MARKETING_ZNS: "Tin Zalo (ZNS) giới thiệu",
  PHONE_VERIFICATION: "Xác minh số điện thoại",
  MARKETING_PERSONALIZED: "Gợi ý theo nhu cầu tìm việc",
};

export default async function NotificationsPage() {
  const viewer = await requireUser();
  const [user, history, hasPhone] = await Promise.all([
    db.user.findUniqueOrThrow({
      where: { id: viewer.id },
      select: { marketingEmail: true, marketingZns: true, interestMarketing: true },
    }),
    db.consentRecord.findMany({
      where: { userId: viewer.id, type: { in: ["MARKETING_EMAIL", "MARKETING_ZNS", "MARKETING_PERSONALIZED"] } },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    db.candidateProfile.count({ where: { userId: viewer.id, phoneHash: { not: null } } }),
  ]);
  return (
    <>
      <PageHeader title="Thông báo" description="Chọn loại tin bạn muốn nhận. Bạn đổi ý lúc nào cũng được." />
      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[999_1_480px] flex-col gap-5">
          <NotificationPrefs
            initial={{ email: user.marketingEmail, zns: user.marketingZns }}
            initialInterest={user.interestMarketing}
            email={viewer.email}
            hasPhone={hasPhone > 0}
          />
          <Panel title="Tin giao dịch" description="Luôn được gửi vì cần thiết cho việc sử dụng dịch vụ.">
            <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-muted-foreground">
              <li>CV của bạn đã tạo xong</li>
              <li>Xác nhận và kết quả yêu cầu về dữ liệu cá nhân</li>
              <li>Thay đổi Điều khoản dịch vụ, Chính sách bảo mật</li>
              <li>Cảnh báo bảo mật tài khoản</li>
            </ul>
          </Panel>
        </div>
        <Panel
          title="Lịch sử đồng ý"
          description="Mỗi lần bạn bật hoặc tắt đều được ghi lại."
          className="min-w-0 flex-[1_1_300px]"
        >
          {history.length === 0 ? (
            <p className="text-sm text-muted-foreground">Chưa có thay đổi nào.</p>
          ) : (
            <ol className="flex flex-col gap-3">
              {history.map((h) => (
                <li
                  key={h.id}
                  className="flex flex-col gap-0.5 border-l-2 pl-3 text-sm"
                  style={{ borderColor: h.granted ? "var(--success)" : "var(--border)" }}
                >
                  <span>
                    <strong>{h.granted ? "Đồng ý" : "Từ chối"}</strong> · {TYPE_LABEL[h.type]}
                  </span>
                  <span className="font-mono text-xs text-muted-foreground">
                    {formatDateTime(h.createdAt)}
                    {h.documentVersion ? ` · chính sách v${h.documentVersion}` : ""}
                  </span>
                </li>
              ))}
            </ol>
          )}
          <p className="mt-4 text-xs text-muted-foreground">
            Xem{" "}
            <Link href="/chinh-sach-nhan-tin" className="font-semibold text-primary">
              Chính sách gửi tin & huỷ đăng ký
            </Link>
            .
          </p>
        </Panel>
      </div>
    </>
  );
}
