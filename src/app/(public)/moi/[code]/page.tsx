import type { Metadata } from "next";
import Link from "next/link";
import { CompanyAvatar } from "@/components/jobs/job-card";
import { EmptyState } from "@/components/page";
import { Button } from "@/components/ui/button";
import { formatDateTime, formatSalaryRange } from "@/lib/format";
import { jobLocationLabel, resolveProvinces } from "@/lib/jobboard";
import { hasDatabase } from "@/lib/runtime";
import { loadHeadhuntGate } from "@/server/collaborator/headhunt-gate";
import { readInvite } from "@/server/collaborator/invite";
import { getJobCatalog } from "@/server/jobboard";
import { DeclineButton } from "./decline-button";

export const dynamic = "force-dynamic";
// Địa chỉ trang mang mã lời mời: không cho tìm kiếm, không gửi sang trang khác
export const metadata: Metadata = {
  title: "Lời mời ứng tuyển",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** Lời mời riêng của cộng tác viên. Mở trang không tạo dữ liệu gì về người xem; chỉ hiện khi lời mời còn dùng được. */
export default async function InvitePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const [invite, open] = hasDatabase()
    ? await Promise.all([readInvite(code), loadHeadhuntGate().then((g) => g.open)])
    : [null, false];
  const usable =
    open &&
    invite !== null &&
    invite.state === "ACTIVE" &&
    invite.jobOpen &&
    invite.inviterActive &&
    Boolean(invite.pitch && invite.collaboratorName);
  return (
    <div className="flex justify-center px-4 pt-10 pb-16 md:pt-16">
      <section className="flex w-full max-w-2xl flex-col gap-6 rounded-3xl border bg-card p-5 md:p-8">
        {usable ? (
          <Invite
            code={code}
            invite={invite}
            place={jobLocationLabel(resolveProvinces(invite.posting.provinceSlugs, (await getJobCatalog()).provinces))}
          />
        ) : (
          <>
            <h1 className="sr-only">Lời mời ứng tuyển</h1>
            <EmptyState
              title="Lời mời không còn dùng được"
              description="Lời mời đã hết hạn, đã dùng, bị huỷ hoặc việc đã dừng tuyển. Bạn vẫn tự tìm việc và ứng tuyển được."
              action={
                <Button asChild variant="brand" size="lg">
                  <Link href="/viec-lam" prefetch={false}>
                    Xem việc đang tuyển
                  </Link>
                </Button>
              }
            />
            {invite?.pitch && (invite.state === "ACTIVE" || invite.state === "EXPIRED") ? (
              <div className="flex flex-col items-center gap-2 border-t pt-5 text-center text-sm">
                <p className="max-w-md text-muted-foreground">
                  Hệ thống còn giữ nhận xét người gửi viết về bạn. Nhận xét tự xoá sau ít ngày, hoặc bạn xoá ngay.
                </p>
                <DeclineButton code={code} name={invite.collaboratorName || "Người gửi"} erase />
              </div>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}

function Invite({
  code,
  invite,
  place,
}: {
  code: string;
  invite: NonNullable<Awaited<ReturnType<typeof readInvite>>>;
  place: string;
}) {
  const { posting } = invite;
  return (
    <>
      <div className="flex items-start gap-4">
        <CompanyAvatar name={posting.company} />
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-sm text-muted-foreground wrap-anywhere">
            Cộng tác viên <strong className="font-semibold text-foreground">{invite.collaboratorName}</strong> mời bạn
            ứng tuyển
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-balance break-words">{posting.title}</h1>
          <p className="text-[15px] text-muted-foreground wrap-anywhere">
            {posting.company} · {place} · {formatSalaryRange(posting.salaryMin, posting.salaryMax)}
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <h2 className="text-sm font-semibold">{invite.collaboratorName} viết về bạn</h2>
        <blockquote className="rounded-2xl bg-muted/60 px-4 py-3 text-[15px] leading-relaxed break-words whitespace-pre-line">
          {invite.pitch}
        </blockquote>
        <p className="text-sm text-muted-foreground">
          {posting.managed ? `sharejob.vn (nhận hồ sơ thay ${posting.company}) và ${posting.company}` : posting.company}{" "}
          chỉ đọc được nhận xét này nếu bạn nộp hồ sơ và đồng ý. Chưa đúng về bạn thì bạn nhắn {invite.collaboratorName}{" "}
          sửa bằng một lời mời mới.
        </p>
      </div>
      <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">
        <li>Bạn tự chọn CV, tự nộp, và tự quyết có cho {invite.collaboratorName} theo dõi hồ sơ hay không.</li>
        <li>Bạn không phải trả phí cho ai. {invite.collaboratorName} có thể nhận hoa hồng nếu bạn được nhận.</li>
        <li>Lời mời dùng được tới {formatDateTime(invite.expiresAt)}.</li>
      </ul>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Button asChild variant="brand" size="lg">
          {/* Không để mã lời mời đi tiếp trên địa chỉ trang; khu thành viên mở ở tab mới như mọi liên kết đổi khu */}
          <a href={`/moi/${code}/ung-tuyen`} target="_blank" rel="noopener">
            Ứng tuyển
          </a>
        </Button>
        <Button asChild variant="outline" size="lg">
          <Link href={`/viec-lam/${posting.slug}`} prefetch={false}>
            Xem chi tiết việc
          </Link>
        </Button>
        <DeclineButton code={code} name={invite.collaboratorName} />
      </div>
    </>
  );
}
