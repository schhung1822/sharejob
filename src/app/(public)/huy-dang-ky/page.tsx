import Link from "next/link";
import { db } from "@/lib/db";
import { verifyUnsubscribeToken } from "@/server/messaging/unsubscribe";
import { ErrorState } from "@/components/page";
import { UnsubscribeForm } from "./unsubscribe-form";

export const metadata = { title: "Huỷ đăng ký nhận tin", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  const token = verifyUnsubscribeToken(t);
  const user = token
    ? await db.user.findUnique({
        where: { id: token.userId },
        select: { status: true, marketingEmail: true, marketingZns: true },
      })
    : null;
  return (
    <div className="flex justify-center px-4 pt-10 md:pt-16">
      <section
        className="glass flex w-full max-w-lg flex-col gap-5 rounded-[2rem] p-6 md:p-8"
        aria-labelledby="unsub-title"
      >
        <div className="flex flex-col gap-1.5">
          <h1 id="unsub-title" className="text-2xl font-semibold tracking-tight">
            Huỷ đăng ký nhận tin
          </h1>
          <p className="text-sm text-muted-foreground">
            Chọn loại tin giới thiệu bạn không muốn nhận nữa. Tin giao dịch cần thiết cho tài khoản vẫn được gửi.
          </p>
        </div>
        {!token || !user || user.status === "DELETED" ? (
          <ErrorState
            title="Liên kết không hợp lệ"
            description="Liên kết có thể đã bị cắt hoặc tài khoản không còn tồn tại. Bạn đăng nhập để quản lý thông báo nhé."
            action={
              <Link href="/app/thong-bao" className="text-sm font-semibold text-primary">
                Quản lý thông báo
              </Link>
            }
          />
        ) : (
          <UnsubscribeForm
            token={t as string}
            channel={token.channel}
            current={{ email: user.marketingEmail, zns: user.marketingZns }}
          />
        )}
      </section>
    </div>
  );
}
