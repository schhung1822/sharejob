import Link from "next/link";
import { redirect } from "next/navigation";
import { UserSearch01Icon } from "@hugeicons/core-free-icons";
import { NativeSelect } from "@/components/jobs/native-select";
import { EmptyState, PageHeader } from "@/components/page";
import { Button } from "@/components/ui/button";
import { CANDIDATE_SEGMENTS, CANDIDATE_SEGMENT_LABELS, CAREER_LEVELS, CAREER_LEVEL_LABELS } from "@/lib/cv-classify";
import { formatNumber } from "@/lib/format";
import {
  parsePoolFilter,
  poolHref,
  POOL_PARAMS,
  SEEKING_OPTIONS,
  TALENT_POOL_MIN_PRIVACY_VERSION,
  TALENT_POOL_MIN_TERMS_VERSION,
} from "@/lib/talent-pool";
import { requireAdmin } from "@/server/auth/session";
import { getJobCatalog } from "@/server/jobboard";
import { getSetting } from "@/server/settings";
import { listTalentPool, POOL_PAGE_SIZE, poolViewsToday } from "@/server/talentpool/data";
import { loadTalentPoolGate, poolLabelsOn } from "@/server/talentpool/gate";
import { Pagination, parsePage } from "../_components/ui";
import { PoolList } from "./pool-list";

export const metadata = { title: "Kho ứng viên" };
export const dynamic = "force-dynamic";

const CLOSED_NOTE = {
  disabled: "Kho ứng viên đang tắt. Bật ở Cài đặt › Kho ứng viên.",
  docs: `Kho ứng viên chưa mở: cần công bố Điều khoản từ bản ${TALENT_POOL_MIN_TERMS_VERSION} và Chính sách bảo mật từ bản ${TALENT_POOL_MIN_PRIVACY_VERSION} ở mục Chính sách.`,
  company:
    "Kho ứng viên chưa mở: cần điền tên pháp nhân ở Cài đặt › Thông tin pháp nhân (tên này nằm trong câu đồng ý).",
} as const;

/**
 * Kho ứng viên (đặc tả F-306): người đã tự đồng ý để chuyên viên tuyển dụng của sharejob.vn xem hồ sơ và liên hệ khi có
 * việc phù hợp. Danh sách chỉ có lựa chọn không định danh; bấm "Xem hồ sơ" là đọc phần nghề nghiệp (không ghi theo từng lần),
 * còn họ tên và liên hệ chỉ hiện khi bấm "Xem họ tên và liên hệ" (ghi nhật ký, có hạn mức ngày, ứng viên thấy số lần). Bộ
 * lọc nằm trên URL và không có thông tin cá nhân.
 */
export default async function TalentPoolAdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requireAdmin("talentpool.view");
  const sp = await searchParams;
  const asked = parsePoolFilter(sp);
  // Phân loại hồ sơ đang tắt thì không lọc theo nhãn và không hiện nhãn (nhãn cũ có thể còn trong cơ sở dữ liệu)
  const labels = await poolLabelsOn();
  const filter = labels ? asked : { ...asked, level: null, segment: null };
  const page = parsePage(typeof sp.page === "string" ? sp.page : undefined);
  const [gate, catalog, { rows, total }, opened, cfg] = await Promise.all([
    loadTalentPoolGate(),
    getJobCatalog(),
    listTalentPool(filter, page, admin.id, labels),
    poolViewsToday(admin.id),
    getSetting("talentPool"),
  ]);
  const fieldName = (slug: string) => catalog.fields.find((f) => f.slug === slug)?.name ?? slug;
  const provinceName = (slug: string) => catalog.provinces.find((p) => p.slug === slug)?.name ?? slug;
  const filtered = Boolean(filter.seeking || filter.field || filter.province || filter.level || filter.segment);
  const pageParams = {
    [POOL_PARAMS.seeking]: filter.seeking?.toLowerCase(),
    [POOL_PARAMS.field]: filter.field ?? undefined,
    [POOL_PARAMS.province]: filter.province ?? undefined,
    [POOL_PARAMS.level]: filter.level ?? undefined,
    [POOL_PARAMS.segment]: filter.segment ?? undefined,
  };
  // Trang vượt quá số trang (hồ sơ vừa rời kho, link cũ): về trang cuối thay vì báo kho trống
  if (total > 0 && !rows.length && page > 1) redirect(poolHref(filter, Math.ceil(total / POOL_PAGE_SIZE)));
  const quotaLeft = Math.max(0, cfg.viewMaxPerDay - opened);

  return (
    <>
      <PageHeader
        title="Kho ứng viên"
        description="Ứng viên đã tự đồng ý để sharejob.vn xem hồ sơ và liên hệ khi có việc phù hợp. Bạn đọc hồ sơ trước; họ tên và liên hệ chỉ hiện khi bạn bấm xem, mỗi lượt được ghi lại."
      />
      {gate.open ? null : (
        <p role="note" className="rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          {CLOSED_NOTE[gate.reason]} Khi đóng, danh sách vẫn hiện nhưng không xem được hồ sơ.
        </p>
      )}

      <form action="/admin/kho-ung-vien" className="flex flex-wrap items-end gap-2" aria-label="Lọc kho ứng viên">
        <label className="flex min-w-40 flex-1 flex-col gap-1 text-sm sm:max-w-56">
          <span className="px-1 text-muted-foreground">Tình trạng</span>
          <NativeSelect name={POOL_PARAMS.seeking} defaultValue={filter.seeking?.toLowerCase() ?? ""}>
            <option value="">Tất cả</option>
            {SEEKING_OPTIONS.map((o) => (
              <option key={o.key} value={o.key.toLowerCase()}>
                {o.label}
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="flex min-w-40 flex-1 flex-col gap-1 text-sm sm:max-w-64">
          <span className="px-1 text-muted-foreground">Ngành muốn làm</span>
          <NativeSelect name={POOL_PARAMS.field} defaultValue={filter.field ?? ""}>
            <option value="">Mọi ngành</option>
            {catalog.fields.map((f) => (
              <option key={f.slug} value={f.slug}>
                {f.name}
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="flex min-w-40 flex-1 flex-col gap-1 text-sm sm:max-w-64">
          <span className="px-1 text-muted-foreground">Nơi muốn làm việc</span>
          <NativeSelect name={POOL_PARAMS.province} defaultValue={filter.province ?? ""}>
            <option value="">Mọi nơi</option>
            {catalog.provinces.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.name}
              </option>
            ))}
          </NativeSelect>
        </label>
        {labels ? (
          <>
            <label className="flex min-w-40 flex-1 flex-col gap-1 text-sm sm:max-w-56">
              <span className="px-1 text-muted-foreground">Cấp bậc</span>
              <NativeSelect name={POOL_PARAMS.level} defaultValue={filter.level ?? ""}>
                <option value="">Mọi cấp bậc</option>
                {CAREER_LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {CAREER_LEVEL_LABELS[l]}
                  </option>
                ))}
              </NativeSelect>
            </label>
            <label className="flex min-w-40 flex-1 flex-col gap-1 text-sm sm:max-w-64">
              <span className="px-1 text-muted-foreground">Nhóm ứng viên</span>
              <NativeSelect name={POOL_PARAMS.segment} defaultValue={filter.segment ?? ""}>
                <option value="">Mọi nhóm</option>
                {CANDIDATE_SEGMENTS.map((s) => (
                  <option key={s} value={s}>
                    {CANDIDATE_SEGMENT_LABELS[s]}
                  </option>
                ))}
              </NativeSelect>
            </label>
          </>
        ) : null}
        <Button type="submit" variant="outline" size="lg">
          Lọc
        </Button>
        {filtered ? (
          <Button asChild variant="ghost" size="lg">
            <Link href="/admin/kho-ung-vien">Bỏ lọc</Link>
          </Button>
        ) : null}
      </form>

      <p className="px-1 text-sm text-muted-foreground">
        {formatNumber(total)} hồ sơ {filtered ? "khớp bộ lọc" : "trong kho"} · hôm nay bạn đã dùng{" "}
        {formatNumber(opened)}/{formatNumber(cfg.viewMaxPerDay)} lượt xem liên hệ
        {gate.open && quotaLeft <= 0 ? ". Bạn vẫn đọc được hồ sơ, quay lại vào ngày mai để xem thêm liên hệ." : ""}
      </p>
      {labels ? (
        <p className="px-1 text-xs text-muted-foreground">
          Cấp bậc và nhóm ứng viên là nhãn do hệ thống ước lượng bằng quy tắc từ chức danh và số năm kinh nghiệm, hoặc
          do ứng viên tự chọn; nhãn có thể chưa đúng. Hồ sơ chưa có nhãn không hiện khi lọc theo cấp bậc hoặc nhóm. Bạn
          đọc hồ sơ rồi mới quyết định, đừng loại ai chỉ vì nhãn.
        </p>
      ) : null}

      {!rows.length ? (
        <section className="rounded-2xl border bg-card">
          <EmptyState
            icon={UserSearch01Icon}
            title={filtered ? "Không có hồ sơ nào khớp" : "Kho ứng viên chưa có ai"}
            description={
              filtered
                ? "Bạn thử bỏ bớt điều kiện lọc."
                : "Ứng viên tham gia ở trang Chấm CV hoặc mục Kho ứng viên trong tài khoản của họ."
            }
            action={
              filtered ? (
                <Button asChild size="lg" variant="outline">
                  <Link href="/admin/kho-ung-vien">Bỏ lọc</Link>
                </Button>
              ) : undefined
            }
          />
        </section>
      ) : (
        <PoolList
          canView={gate.open}
          quota={quotaLeft}
          rows={rows.map((r) => ({
            ...r,
            fields: r.fields.map(fieldName),
            provinces: r.provinces.map(provinceName),
          }))}
        />
      )}
      <Pagination
        page={page}
        pageSize={POOL_PAGE_SIZE}
        total={total}
        basePath="/admin/kho-ung-vien"
        params={pageParams}
      />
    </>
  );
}
