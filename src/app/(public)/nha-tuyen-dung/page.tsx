import type { Metadata } from "next";
import { CheckmarkCircle02Icon, Mail01Icon, SecurityCheckIcon, SentIcon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { ApplicantBoard } from "@/components/landing/applicant-board";
import { order, ScrollProgress } from "@/components/landing/effects";
import { HeroTiles } from "@/components/landing/hero-backgrounds";
import { HeroMotion } from "@/components/landing/hero-motion";
import { PostingGuide, WhereItShows } from "@/components/landing/employer";
import { OrderForm } from "@/components/landing/order-form";
import { FeeEstimator } from "@/components/landing/fee-estimator";
import { FeeSchedule } from "@/components/landing/fee-schedule";
import { CtaBand, Eyebrow, Faq, Section, SectionHeading, Steps, type FaqItem } from "@/components/landing/parts";
import { Button } from "@/components/ui/button";
import { buildFeeSchedule, collectSummary } from "@/lib/fee-schedule";
import { formatNumber } from "@/lib/format";
import { resumeHref } from "@/lib/resume-path";
import { hasDatabase } from "@/lib/runtime";
import { trialLink } from "@/lib/trial-link";
import { cn } from "@/lib/utils";
import { getJobCatalog } from "@/server/jobboard";
import { canDraftFromLink } from "@/server/jobposting/draft-availability";
import { loadOrderGate } from "@/server/orders/gate";
import { getSetting } from "@/server/settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Dành cho doanh nghiệp",
  description:
    "Đăng tin tuyển dụng miễn phí trên sharejob.vn. Tin được kiểm tra trước khi hiển thị, ứng viên nộp hồ sơ qua sharejob.vn và bạn nhận trong hộp thư hồ sơ.",
};

const n = (value: number) => formatNumber(value, 1);
const range = (min: number, max: number) => (min === max ? n(min) : `${n(min)} - ${n(max)}`);
const POST_HREF = resumeHref("/app/tin-tuyen-dung/moi");

type Plan = { name: string; price: string; unit: string; lines: string[]; order?: "worker" | "technician" };

function CheckList({ items }: { items: readonly string[] }) {
  return (
    <ul className="flex flex-col gap-2.5 text-[15px]">
      {items.map((t) => (
        <li key={t} className="flex gap-2.5">
          <Icon icon={CheckmarkCircle02Icon} size={18} className="mt-0.5 shrink-0 text-success-foreground" />
          {t}
        </li>
      ))}
    </ul>
  );
}

/** Khu doanh nghiệp: đăng tin miễn phí (đang có) và dịch vụ tuyển hộ (sắp ra mắt, phí dự kiến). */
export default async function ForEmployersPage() {
  const [jobs, fee, company] = await Promise.all([getSetting("jobs"), getSetting("partner"), getSetting("company")]);
  const open = jobs.postingEnabled;
  // Form đặt đơn khu công nghiệp: chỉ hiện khi đang bật và Chính sách bảo mật đã nói về dữ liệu của đơn
  const orderGate = await loadOrderGate();
  const orderProvinces = orderGate.open ? (await getJobCatalog()).provinces.filter((p) => !p.isRemote) : [];
  // Chỉ nhắc "dán link, AI viết giúp" khi tính năng thật sự mở (công tắc, nhà cung cấp AI, Chính sách bảo mật đủ mới)
  const aiLink = hasDatabase() ? await canDraftFromLink() : false;
  const descMin = jobs.descriptionMinChars;
  const trial = trialLink(fee.trialUrl, company.email);
  // Mốc thu phí và chi hoa hồng: cùng một nguồn với trang cộng tác viên (src/lib/fee-schedule.ts)
  const schedule = buildFeeSchedule(fee);
  const planOf = (id: "pro" | "early" | "worker" | "technician") => schedule.find((p) => p.id === id)!;

  const facts = [
    { label: "Phí đăng tin", value: "0 đồng" },
    { label: "Thời gian hiển thị", value: `${jobs.postingDays} ngày` },
    { label: "Duyệt tin", value: "Trước khi hiển thị" },
    { label: "Nhận hồ sơ", value: "Hộp thư hồ sơ" },
  ];

  const steps = [
    {
      icon: SentIcon,
      title: "Điền tin trong vài phút",
      text: `Cần tên và website công ty, vị trí, ngành, mức lương, nơi làm việc, mô tả công việc${descMin > 0 ? ` (tối thiểu ${formatNumber(descMin)} ký tự)` : ""}, mã số thuế và tên pháp lý của doanh nghiệp.${aiLink ? " Chưa có sẵn nội dung? Dán link website hoặc tin cũ, AI đọc và viết nháp để bạn sửa." : ""}`,
    },
    {
      icon: SecurityCheckIcon,
      title: "Chúng tôi kiểm tra",
      text: "Xem website công ty, đối chiếu mã số thuế và tên pháp lý, rồi duyệt nội dung tin. Tin phân biệt đối xử hoặc thu tiền người tìm việc sẽ bị từ chối.",
    },
    {
      icon: Mail01Icon,
      title: "Nhận hồ sơ trên sharejob.vn",
      text: `Tin hiển thị ${jobs.postingDays} ngày trên trang việc làm. Ứng viên nộp CV ngay trên tin, bạn xem hồ sơ trong hộp thư và nhận email báo.`,
    },
  ];

  const plans: Plan[] = [
    {
      name: "Chuyên viên và quản lý",
      price: `${range(fee.proFeeMonthsMin, fee.proFeeMonthsMax)} tháng lương`,
      unit: `mỗi người tuyển được, tối thiểu ${n(fee.proFeeMinMillion)} triệu`,
      lines: [
        `Thanh toán ${collectSummary(planOf("pro"))}`,
        `Bảo hành ${fee.proGuaranteeDays} ngày: nếu người đó nghỉ, bạn chọn tìm người thay thế hoặc dừng các đợt phí còn lại`,
        `Phí kích hoạt ${range(fee.activationFeeMinMillion, fee.activationFeeMaxMillion)} triệu trả trước, được trừ vào phí khi tuyển được người`,
      ],
    },
    {
      name: "Thực tập và mới tốt nghiệp",
      price: `${range(fee.earlyFeeMinMillion, fee.earlyFeeMaxMillion)} triệu`,
      unit: "mỗi người tuyển được",
      lines: [
        `Mới tốt nghiệp: bảo hành ${fee.earlyGuaranteeDays} ngày, thanh toán ${collectSummary(planOf("early"))}`,
        "Thực tập sinh: không bảo hành, trả một lần khi đi làm",
        "Hai nhóm cùng mức phí",
      ],
    },
    {
      name: "Lao động phổ thông khu công nghiệp",
      order: "worker",
      price: `${range(fee.workerFeeMinMillion, fee.workerFeeMaxMillion)} triệu`,
      unit: "mỗi người",
      lines: [
        `Thanh toán ${collectSummary(planOf("worker"))}`,
        "Không có bảo hành riêng: phí tính theo mốc ngày công, chỉ thu khi người lao động đã làm đủ ngày ở từng mốc",
        `Đơn từ ${formatNumber(fee.workerMinHeads)} người`,
      ],
    },
    {
      name: "Kỹ thuật viên khu công nghiệp",
      order: "technician",
      price: `${range(fee.technicianFeeMonthsMin, fee.technicianFeeMonthsMax)} tháng lương`,
      unit: "mỗi người",
      lines: [
        `Thanh toán ${collectSummary(planOf("technician"))}`,
        "Không có bảo hành riêng: đợt cuối chỉ thu khi kỹ thuật viên đã làm đến ngày thứ 60",
        `Đơn từ ${formatNumber(fee.technicianMinHeads)} người`,
      ],
    },
  ];

  const faq: FaqItem[] = [
    {
      q: "Đăng tin có mất phí không?",
      a: "Không. Đăng tin miễn phí. Dịch vụ tuyển hộ có tính phí và hiện chưa mở.",
    },
    {
      q: "Tuyển hộ: người vừa tuyển nghỉ trong thời gian bảo hành thì sao?",
      a: `Theo dự kiến, bạn báo ngày người đó nghỉ và chọn một trong hai: chúng tôi tìm người thay thế và bạn chỉ trả tiếp các đợt chưa tới mốc, tổng phí không vượt mức của một người; hoặc bạn dừng trả các đợt phí còn lại. Chúng tôi không cam kết thời gian tìm được người thay thế. Thời gian bảo hành là ${fee.proGuaranteeDays} ngày với chuyên viên và quản lý, ${fee.earlyGuaranteeDays} ngày với mới tốt nghiệp. Thực tập sinh và khu công nghiệp không có bảo hành riêng.`,
    },
    {
      q: "Tôi cần chuẩn bị gì để đăng tin?",
      a: `Một tài khoản Google để đăng nhập, tên và website (hoặc fanpage) công ty, vị trí cần tuyển, ngành, mức lương, nơi làm việc, mô tả công việc, mã số thuế và tên pháp lý của doanh nghiệp để chúng tôi xác minh. Yêu cầu ứng viên và quyền lợi không bắt buộc nhưng giúp tin được quan tâm hơn.`,
    },
    ...(aiLink
      ? [
          {
            q: "Chưa có sẵn mô tả công việc thì sao?",
            a: 'Bạn dán link website hoặc tin tuyển dụng cũ của chính công ty vào ô "AI viết nháp" trong form đăng tin. Chúng tôi đọc phần chữ công khai của trang (đã che email, số điện thoại) để AI viết nháp mô tả, yêu cầu và quyền lợi. Bạn đọc lại, sửa và chịu trách nhiệm về nội dung trước khi gửi. Trang cần đăng nhập như Facebook, Zalo chưa đọc được: bạn sao chép nội dung dán vào ô ý chính.',
          },
        ]
      : []),
    {
      q: "Bao lâu thì tin được hiển thị?",
      a: "Tin hiển thị sau khi chúng tôi xác minh doanh nghiệp (website, mã số thuế, tên pháp lý) và duyệt nội dung tin. Bạn xem trạng thái ở trang Tin tuyển dụng trong tài khoản.",
    },
    {
      q: "Tin như thế nào sẽ bị từ chối?",
      a: "Tin phân biệt đối xử (giới tính, độ tuổi, vùng miền, khuyết tật...), tin thu tiền người tìm việc, hoặc tin không xác minh được công ty.",
    },
    {
      q: "Ứng viên có phải trả tiền khi ứng tuyển không?",
      a: "Không. Người tìm việc không phải trả bất kỳ khoản nào. Tin đòi tiền ứng viên sẽ bị từ chối.",
    },
    {
      q: "Hồ sơ ứng viên gửi về đâu?",
      a: "Ứng viên nộp CV ngay trên tin, sharejob.vn chuyển hồ sơ vào hộp thư hồ sơ của bạn và báo qua email (email không kèm CV). Doanh nghiệp được xác minh thì mới nhận và xem được hồ sơ.",
    },
    {
      q: "Tôi sửa hoặc đóng tin được không?",
      a: `Được. Bạn đóng tin bất cứ lúc nào. Tin đã sửa sẽ được kiểm tra lại trước khi hiển thị. Mỗi tin hiển thị ${jobs.postingDays} ngày.`,
    },
  ];

  const trialButton = (className: string) =>
    trial ? (
      <div className="flex flex-col items-start gap-2">
        <Button asChild size="lg" variant="default" className={className}>
          <a href={trial.href} {...(trial.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
            <Icon icon={SentIcon} /> Đăng ký dùng thử tuyển hộ
          </a>
        </Button>
        <p className="text-sm text-muted-foreground">
          {trial.external ? "Mở Zalo" : "Mở email"} với nội dung điền sẵn: bạn gửi tên, số điện thoại / Zalo và vị trí
          cần tuyển, chúng tôi liên hệ lại. Trang web không lưu thông tin này.
        </p>
      </div>
    ) : null;

  const postButton = (className: string, variant: "default" | "brand" = "default") =>
    open ? (
      <Button asChild size="lg" variant={variant} className={className}>
        <a href={POST_HREF}>
          <Icon icon={SentIcon} /> Đăng tin miễn phí
        </a>
      </Button>
    ) : null;

  return (
    <div className="flex flex-col gap-16 md:gap-24">
      <ScrollProgress />
      <div className="flex flex-col gap-3">
        <section aria-labelledby="doanh-nghiep" className="relative isolate">
          <HeroMotion>
            <HeroTiles center />
            <div className="mx-auto w-full max-w-page px-4 pt-8 pb-12 md:px-6 md:pt-12">
              <ApplicantBoard>
                <div className="rise">
                  <Eyebrow dot>Dành cho doanh nghiệp</Eyebrow>
                </div>
                <h1
                  id="doanh-nghiep"
                  className="rise text-[1.75rem] leading-tight font-bold tracking-tight text-balance sm:text-4xl md:text-5xl xl:text-[3.4rem] xl:leading-[1.1]"
                  style={order(1)}
                >
                  Đăng tin <span className="whitespace-nowrap">tuyển dụng</span>{" "}
                  <span className="whitespace-nowrap">miễn phí,</span>{" "}
                  <span className="block">
                    <span className="text-brand-gradient">
                      nhận <span className="whitespace-nowrap">hồ sơ</span>{" "}
                      <span className="whitespace-nowrap">ngay trên web.</span>
                    </span>
                  </span>
                </h1>
                <p className="rise max-w-xl text-base text-pretty text-muted-foreground md:text-lg" style={order(2)}>
                  Tin của bạn xuất hiện trên trang việc làm và bản đồ việc làm theo tỉnh/thành. Ứng viên nộp hồ sơ ngay
                  trên tin, bạn nhận trong hộp thư hồ sơ.
                </p>
                {open ? (
                  <div className="rise flex flex-wrap justify-center gap-3" style={order(3)}>
                    {postButton("shine h-12 px-6 text-base", "brand")}
                    <Button asChild size="lg" variant="outline" className="h-12 bg-card px-6 text-base">
                      <a href="#cach-hoat-dong">Xem cách hoạt động</a>
                    </Button>
                  </div>
                ) : (
                  <p className="rounded-2xl border bg-card px-4 py-3 text-sm">Hiện trang tạm ngưng nhận tin mới.</p>
                )}
              </ApplicantBoard>
            </div>
          </HeroMotion>
        </section>
        <dl className="mx-auto grid w-full max-w-page grid-cols-2 gap-3 px-3 md:px-4 lg:grid-cols-4">
          {facts.map((f, i) => (
            <div
              key={f.label}
              className="rise glow-card lift flex flex-col gap-1 rounded-3xl border bg-card p-5"
              style={order(i + 4)}
            >
              <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{f.label}</dt>
              <dd className="text-lg font-bold tracking-tight text-primary">{f.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <Section labelledBy="hien-o-dau">
        <SectionHeading
          center
          id="hien-o-dau"
          eyebrow="Tin của bạn hiện ở đâu"
          title="Một lần đăng, ba chỗ để ứng viên thấy"
        />
        <WhereItShows />
      </Section>

      <Section labelledBy="cach-hoat-dong">
        <SectionHeading
          id="cach-hoat-dong"
          eyebrow="Cách hoạt động"
          title="Từ lúc đăng tin đến lúc nhận hồ sơ"
          description="Ba bước, không cần gọi điện hay ký hợp đồng."
        />
        <Steps items={steps} />
      </Section>

      <Section labelledBy="viet-tin">
        <SectionHeading
          id="viet-tin"
          eyebrow="Viết tin"
          title="Viết thế nào để được duyệt và dễ có người ứng tuyển?"
          description="Tin tuyển dụng rõ ràng giúp ứng viên hiểu đúng công việc và chủ động ứng tuyển. Hãy cung cấp thông tin đầy đủ, trung thực và tránh những nội dung vi phạm quy định."
        />
        <PostingGuide />
      </Section>

      <Section labelledBy="cach-tuyen">
        <SectionHeading
          center
          id="cach-tuyen"
          eyebrow="Hai cách tuyển"
          title="Tự tuyển miễn phí, hoặc để chúng tôi tìm giúp"
        />
        <div className="reveal-grid mx-auto grid w-full max-w-4xl gap-3 md:grid-cols-2">
          <div className="lift flex flex-col gap-4 rounded-3xl border-2 border-primary/50 bg-card p-6 md:p-8">
            <p
              className={cn(
                "w-fit rounded-4xl px-3 py-1 text-xs font-semibold",
                open ? "bg-success/15 text-success-foreground" : "bg-muted text-muted-foreground",
              )}
            >
              {open ? "Đang mở" : "Tạm ngưng"}
            </p>
            <div className="flex flex-col gap-1">
              <h3 className="text-xl font-semibold">Đăng tin</h3>
              <p className="tabular text-3xl font-bold tracking-tight text-primary">0 đồng</p>
            </div>
            <CheckList
              items={[
                `Tin hiển thị ${jobs.postingDays} ngày`,
                "Có trên trang việc làm và bản đồ việc làm",
                "Hồ sơ về hộp thư hồ sơ của bạn",
                "Đóng tin bất cứ lúc nào",
              ]}
            />
            {postButton("mt-auto w-fit", "brand")}
          </div>
          <div className="glow-card lift flex flex-col gap-4 rounded-3xl border bg-card p-6 md:p-8">
            <p className="w-fit rounded-4xl bg-warning/20 px-3 py-1 text-xs font-semibold text-warning-foreground">
              Sắp ra mắt
            </p>
            <div className="flex flex-col gap-1">
              <h3 className="text-xl font-semibold">Tuyển hộ</h3>
              <p className="text-3xl font-bold tracking-tight">Trả theo kết quả</p>
            </div>
            <CheckList
              items={[
                "Chúng tôi tìm và giới thiệu ứng viên cho bạn",
                "Phí dịch vụ tính theo người tuyển được",
                "Một số gói có thời gian bảo hành",
                "Một số gói có phí kích hoạt trả trước, trừ vào phí dịch vụ",
              ]}
            />
            <div className="mt-auto flex flex-wrap gap-2">
              {trialButton("w-fit")}
              {fee.showFees ? (
                <Button asChild size="lg" variant="outline" className="w-fit">
                  <a href="#bang-phi">Xem phí dự kiến</a>
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      </Section>

      {fee.showFees ? (
        <>
          <Section labelledBy="bang-phi">
            <SectionHeading
              id="bang-phi"
              eyebrow="Sắp ra mắt"
              title="Phí dịch vụ tuyển hộ dự kiến"
              description="Dịch vụ chưa mở, các mức dưới đây có thể thay đổi. Ứng viên không bao giờ phải trả phí."
            />
            <FeeEstimator
              rates={{
                proMonthsMin: fee.proFeeMonthsMin,
                proMonthsMax: fee.proFeeMonthsMax,
                proMinMillion: fee.proFeeMinMillion,
                earlyMinMillion: fee.earlyFeeMinMillion,
                earlyMaxMillion: fee.earlyFeeMaxMillion,
              }}
            />
            <ul className="reveal-grid grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {plans.map((p) => (
                <li key={p.name} className="glow-card lift flex flex-col gap-3 rounded-3xl border bg-card p-6">
                  <h3 className="text-[15px] font-semibold">{p.name}</h3>
                  <div className="flex flex-col">
                    <span className="tabular text-2xl font-bold tracking-tight text-primary">{p.price}</span>
                    <span className="text-sm text-muted-foreground">{p.unit}</span>
                  </div>
                  <div className={cn("border-t pt-3 text-sm [&_ul]:text-sm")}>
                    <CheckList items={p.lines} />
                  </div>
                  {p.order && orderGate.open ? (
                    <Button asChild variant="outline" className="mt-auto w-fit">
                      <a href="#dat-don" data-order-plan={p.order}>
                        Đặt đơn
                      </a>
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
            {trialButton("w-fit")}
          </Section>

          <Section labelledBy="moc-thanh-toan">
            <SectionHeading
              id="moc-thanh-toan"
              eyebrow="Mốc thu và chi"
              title="Bạn trả theo mốc, cộng tác viên nhận theo mốc"
              description="Cùng một bảng mốc với trang dành cho cộng tác viên. Phí thu xong trong tối đa 60 ngày kể từ ngày ứng viên đi làm, hoa hồng chỉ chi sau khi bạn đã trả phí của mốc đó."
            />
            <FeeSchedule plans={schedule} />
          </Section>
        </>
      ) : null}

      {orderGate.open ? (
        <Section labelledBy="dat-don">
          <SectionHeading
            id="dat-don"
            eyebrow="Khu công nghiệp"
            title="Đăng ký đặt đơn tuyển số lượng lớn"
            description={`Lao động phổ thông từ ${formatNumber(orderGate.minHeads.worker)} người, kỹ thuật viên từ ${formatNumber(orderGate.minHeads.technician)} người. Gửi đơn chưa phải ký hợp đồng và chưa phát sinh phí.`}
          />
          <OrderForm
            provinces={orderProvinces.map((p) => ({ slug: p.slug, name: p.name }))}
            minHeads={orderGate.minHeads}
            consentText={orderGate.consentText}
          />
        </Section>
      ) : null}

      <Faq items={faq} />

      <CtaBand
        id="dang-tin-ngay"
        title="Bạn đang cần tuyển vị trí nào?"
        description={
          open
            ? "Đăng tin miễn phí. Chỉ cần đăng nhập bằng Google."
            : "Hiện trang tạm ngưng nhận tin mới. Bạn quay lại sau nhé."
        }
      >
        {postButton("shine h-12 px-6 text-base", "brand")}
      </CtaBand>
    </div>
  );
}
