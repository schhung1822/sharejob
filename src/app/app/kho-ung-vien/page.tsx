import Link from "next/link";
import { UserSearch01Icon } from "@hugeicons/core-free-icons";
import { EmptyState, PageHeader, Panel } from "@/components/page";
import { LeavePoolButton, TalentPoolForm } from "@/components/talent-pool/pool-form";
import { Button } from "@/components/ui/button";
import { formatDate, formatNumber } from "@/lib/format";
import { POOL_RENEW_SOON_DAYS, poolDaysLeft, SEEKING_LABELS } from "@/lib/talent-pool";
import { requireUser } from "@/server/auth/session";
import { getJobCatalog } from "@/server/jobboard";
import { loadOwnTalentPool, type OwnTalentPool } from "@/server/talentpool/data";
import { loadTalentPoolGate } from "@/server/talentpool/gate";

export const metadata = { title: "Kho ứng viên" };

const USES = [
  "Chuyên viên tuyển dụng của sharejob.vn xem hồ sơ bạn đang lưu và liên hệ với bạn khi có việc phù hợp.",
  "Chuyên viên đọc phần nghề nghiệp của hồ sơ trước (các ô họ tên và liên hệ chưa hiện). Mỗi lần họ tên và liên hệ của bạn được xem đều được ghi lại, bạn thấy số lần ngay trên trang này.",
  "Hồ sơ trong kho không được chuyển cho nhà tuyển dụng hay cộng tác viên và không được gửi cho AI. Muốn gửi hồ sơ cho một nhà tuyển dụng thì bạn tự ứng tuyển.",
  "Bạn rời kho bất cứ lúc nào. Rời kho không ảnh hưởng tới hồ sơ, CV và các lần ứng tuyển của bạn.",
];

function Status({ own }: { own: OwnTalentPool }) {
  const daysLeft = poolDaysLeft(own.expiresAt);
  const line =
    own.state === "active"
      ? `Bạn đang ở trong kho ứng viên đến hết ${formatDate(own.expiresAt)}.`
      : own.state === "expired"
        ? `Lần đồng ý của bạn đã hết hạn ngày ${formatDate(own.expiresAt)}. Chuyên viên không còn xem được hồ sơ của bạn.`
        : "Cách dùng kho ứng viên đã thay đổi nên chuyên viên đang tạm không xem được hồ sơ của bạn. Bạn đọc lại câu đồng ý bên dưới, tích rồi lưu để tiếp tục.";
  return (
    <section
      id="pool-status"
      tabIndex={-1}
      aria-label="Tình trạng tham gia"
      className="flex flex-col gap-1.5 rounded-2xl border bg-card px-5 py-4 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <p className="font-semibold">{line}</p>
      <p className="text-muted-foreground">
        {SEEKING_LABELS[own.seeking]} · tham gia từ {formatDate(own.joinedAt)} ·{" "}
        {own.views > 0
          ? `liên hệ của bạn đã được xem ${formatNumber(own.views)} lần${own.lastViewAt ? `, gần nhất ${formatDate(own.lastViewAt)}` : ""}`
          : "liên hệ của bạn chưa được xem lần nào"}
      </p>
      {own.state === "active" && daysLeft <= POOL_RENEW_SOON_DAYS ? (
        <p role="note" className="text-muted-foreground">
          Còn {formatNumber(daysLeft)} ngày nữa là hết hạn. Bạn tích ô gia hạn bên dưới rồi lưu nếu muốn ở lại.
        </p>
      ) : null}
    </section>
  );
}

/** Kho ứng viên (đặc tả F-306): ứng viên tự đồng ý để chuyên viên tuyển dụng của sharejob.vn xem hồ sơ và liên hệ. */
export default async function TalentPoolPage() {
  const viewer = await requireUser();
  const [gate, own] = await Promise.all([loadTalentPoolGate(), loadOwnTalentPool(viewer.id)]);
  const header = (
    <PageHeader
      title="Kho ứng viên"
      description="Tự nguyện: cho phép chuyên viên tuyển dụng của sharejob.vn xem hồ sơ của bạn và liên hệ khi có việc phù hợp."
    />
  );

  if (!gate.open)
    return (
      <>
        {header}
        {own ? (
          <>
            <Status own={own} />
            <Panel
              title="Kho ứng viên đang tạm đóng"
              description="sharejob.vn đang tạm ngừng dùng kho ứng viên nên chuyên viên không xem được hồ sơ của bạn. Bạn vẫn rời kho được."
            >
              <LeavePoolButton />
            </Panel>
          </>
        ) : (
          <section className="rounded-2xl border bg-card">
            <EmptyState
              icon={UserSearch01Icon}
              title="Kho ứng viên chưa mở"
              description="Khi mở, bạn có thể cho phép chuyên viên tuyển dụng của sharejob.vn liên hệ khi có việc phù hợp."
              action={
                <Button asChild size="lg" variant="outline">
                  <Link href="/viec-lam">Xem việc đang tuyển</Link>
                </Button>
              }
            />
          </section>
        )}
      </>
    );

  if (!viewer.hasProfile)
    return (
      <>
        {header}
        {own ? <Status own={own} /> : null}
        <section className="rounded-2xl border bg-card">
          <EmptyState
            icon={UserSearch01Icon}
            title="Bạn cần lưu hồ sơ trước"
            description="Kho ứng viên dùng chính hồ sơ bạn lưu trên sharejob.vn, không cần tải thêm tệp nào."
            action={
              <Button asChild size="lg" variant="brand">
                <Link href="/app/ho-so?lan-dau=1">Nhập hồ sơ</Link>
              </Button>
            }
          />
        </section>
        {own ? <LeavePoolButton className="self-start" /> : null}
      </>
    );

  const catalog = await getJobCatalog();
  return (
    <>
      {header}
      {own ? <Status own={own} /> : null}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <Panel
          title={own ? "Lựa chọn của bạn" : "Tham gia kho ứng viên"}
          description="Các lựa chọn giúp chuyên viên tuyển dụng tìm đúng người cho từng việc. Bạn đổi được bất cứ lúc nào."
        >
          <TalentPoolForm
            key={own ? own.confirmedAt.toISOString() : "none"}
            member={
              own
                ? {
                    seeking: own.seeking,
                    fields: own.fields,
                    provinces: own.provinces,
                    valid: own.state === "active",
                  }
                : null
            }
            fields={catalog.fields.map((f) => ({ slug: f.slug, name: f.name }))}
            provinces={catalog.provinces.map((p) => ({ slug: p.slug, name: p.name }))}
            consent={gate.consent}
            months={gate.months}
            primary
          />
        </Panel>
        <Panel title="Kho ứng viên dùng để làm gì" className="max-lg:order-first">
          <ul className="flex list-disc flex-col gap-2.5 pl-5 text-sm leading-relaxed text-muted-foreground">
            {USES.map((u) => (
              <li key={u}>{u}</li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-muted-foreground">
            Chi tiết xem tại{" "}
            <Link href="/bao-mat" className="font-medium text-primary hover:underline">
              Chính sách bảo mật
            </Link>
            .
          </p>
        </Panel>
      </div>
    </>
  );
}
