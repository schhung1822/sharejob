import type { Metadata } from "next";
import Link from "next/link";
import {
  CheckmarkCircle02Icon,
  Search01Icon,
  TaskDone01Icon,
  UserAdd01Icon,
  Wallet01Icon,
} from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { CommissionCalculator } from "@/components/landing/commission-calculator";
import { FeeSchedule } from "@/components/landing/fee-schedule";
import { order, ScrollProgress } from "@/components/landing/effects";
import { HeroTiles } from "@/components/landing/hero-backgrounds";
import { HeroMotion } from "@/components/landing/hero-motion";
import { CtaBand, Eyebrow, Faq, Section, SectionHeading, Steps, type FaqItem } from "@/components/landing/parts";
import { Duties, Personas, PlacementStory, RankLadder } from "@/components/landing/recruiter";
import { ReferralChannels } from "@/components/landing/referral-channels";
import { Button } from "@/components/ui/button";
import { buildFeeSchedule, salaryForFee } from "@/lib/fee-schedule";
import { formatNumber } from "@/lib/format";
import { resumeHref } from "@/lib/resume-path";
import { getSetting } from "@/server/settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Dành cho cộng tác viên tuyển dụng",
  description:
    "Chương trình cộng tác viên của sharejob.vn đang được chuẩn bị: giới thiệu người phù hợp cho doanh nghiệp. Hoa hồng và thời điểm mở sẽ được công bố khi chương trình sẵn sàng.",
};

const STEPS = [
  {
    icon: Search01Icon,
    title: "Chọn việc",
    text: "Xem các vị trí doanh nghiệp đang cần người và chọn việc hợp với người quen của bạn.",
  },
  {
    icon: UserAdd01Icon,
    title: "Giới thiệu ứng viên",
    text: "Ứng viên đồng ý trước, hồ sơ mới được gửi cho doanh nghiệp.",
  },
  { icon: TaskDone01Icon, title: "Theo dõi phỏng vấn", text: "Bạn biết hồ sơ mình giới thiệu đang ở bước nào." },
  {
    icon: Wallet01Icon,
    title: "Nhận hoa hồng",
    text: "Theo dự kiến, trả theo mốc, sau khi doanh nghiệp thanh toán phí của mốc đó. Gói chuyên viên, quản lý: đợt sau chỉ trả khi ứng viên làm qua thời gian bảo hành.",
  },
];

const PRINCIPLES = [
  "Không thu bất kỳ khoản phí nào của người tìm việc.",
  "Không gửi hồ sơ của ai khi người đó chưa đồng ý.",
  "Không gửi tin hàng loạt cho người chưa đồng ý nhận.",
];

const faqItems = (hint: { first: number; last: number; guaranteeDays: number }): FaqItem[] => [
  {
    q: "Tôi đăng ký làm cộng tác viên ở đâu?",
    a: "Bạn bấm Đăng ký trước, đăng nhập bằng Google rồi chọn vai trò Cộng tác viên. Chương trình chưa mở nên chưa nhận hồ sơ giới thiệu và chưa tính hoa hồng.",
  },
  {
    q: "Tôi chưa từng làm tuyển dụng thì có tham gia được không?",
    a: "Theo dự kiến là được. Bạn biết ai phù hợp thì giới thiệu người đó. Hạng của bạn tăng theo kết quả bạn đạt được.",
  },
  {
    q: "Tuyển hộ và Chia sẻ link khác nhau thế nào?",
    a: "Tuyển hộ là bạn mời riêng từng người mình biết, kèm nhận xét ngắn, và theo dõi từng vòng phỏng vấn. Chia sẻ link là bạn đăng link của một tin để ai thấy hợp thì tự nộp. Theo dự kiến, hai cách dùng chung hạng, hoa hồng và ví, bạn dùng cách nào cũng được.",
  },
  {
    q: "Tham gia có mất phí không?",
    a: "Theo dự kiến, cộng tác viên không phải trả phí tham gia.",
  },
  {
    q: "Khi nào cộng tác viên nhận hoa hồng?",
    a: `Theo dự kiến, hoa hồng trả theo mốc và chỉ sau khi doanh nghiệp đã thanh toán phí của mốc đó. Với chuyên viên và quản lý: ${formatNumber(hint.first, 1)}% hoa hồng sau khi doanh nghiệp trả đợt phí đầu, ${formatNumber(hint.last, 1)}% còn lại khi ứng viên làm qua ${hint.guaranteeDays} ngày bảo hành và doanh nghiệp đã trả đủ. Các nhóm khác xem bảng mốc trên trang. Nếu ứng viên nghỉ trong thời gian bảo hành thì không có đợt sau.`,
  },
  {
    q: "Ứng viên có phải trả tiền cho cộng tác viên không?",
    a: "Không. Người tìm việc không phải trả bất kỳ khoản nào.",
  },
  {
    q: "Tôi gửi hồ sơ khi người đó chưa biết được không?",
    a: "Không. Ứng viên phải đồng ý trước, hồ sơ mới được gửi cho doanh nghiệp.",
  },
];

/** Khu cộng tác viên: trang giới thiệu, không thu dữ liệu tại đây. Đăng ký trước đi qua đăng nhập và chọn vai trò. */
export default async function ForRecruitersPage() {
  const [fee, headhunt, collaborator] = await Promise.all([
    getSetting("partner"),
    getSetting("headhunt"),
    getSetting("collaborator"),
  ]);
  const schedule = buildFeeSchedule(fee);
  const pro = schedule.find((p) => p.id === "pro")!;
  const faq = faqItems({
    first: pro.rows[0]!.payoutPct,
    last: pro.rows[pro.rows.length - 1]!.payoutPct,
    guaranteeDays: fee.proGuaranteeDays,
  });
  const ranks = [
    { name: "Đồng", condition: "Mới tham gia", rate: fee.commissionBronze },
    { name: "Bạc", condition: "Đã có 1 ứng viên được mời nhận việc", rate: fee.commissionSilver },
    { name: "Vàng", condition: "Đã có 2 ứng viên đi làm", rate: fee.commissionGold },
    { name: "Bạch kim", condition: "Đã có 5 ứng viên đi làm", rate: fee.commissionPlatinum },
    { name: "Kim cương", condition: "Đã có 10 ứng viên đi làm", rate: fee.commissionDiamond },
  ];

  // Ví dụ dùng chung cho hộp tính, câu chuyện và bảng mốc: phí 30 triệu, hạng Vàng
  const exampleFee = 30;
  const exampleRank = ranks[2]!;
  const example = {
    feeMillion: exampleFee,
    salaryMillion: salaryForFee(exampleFee, fee.proFeeMonthsMin, fee.proFeeMonthsMax),
    rankName: exampleRank.name,
    ratePct: exampleRank.rate,
  };

  return (
    <div className="flex flex-col gap-16 md:gap-24">
      <ScrollProgress />
      <section aria-labelledby="ctv" className="relative isolate">
        <HeroMotion>
          <HeroTiles />
          <div
            className={
              fee.showFees
                ? "mx-auto grid w-full max-w-page items-center gap-10 px-4 pt-8 pb-14 md:px-6 md:pt-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
                : "mx-auto flex w-full max-w-page px-4 pt-8 pb-14 md:px-6 md:pt-12"
            }
          >
            <div className="flex min-w-0 flex-col items-start gap-5">
              <div className="rise">
                <Eyebrow dot>Sắp ra mắt · Nhận đăng ký trước</Eyebrow>
              </div>
              <h1
                id="ctv"
                className="rise text-4xl font-bold tracking-tight text-balance md:text-5xl xl:text-6xl xl:leading-[1.12]"
                style={order(1)}
              >
                Giới thiệu đúng người, <br />
                <span className="text-brand-gradient">nhận hoa hồng.</span>
              </h1>
              <p className="rise max-w-xl text-base text-pretty text-muted-foreground md:text-lg" style={order(2)}>
                Chúng tôi đang chuẩn bị chương trình cộng tác viên tuyển dụng và chưa gửi hồ sơ của ai cho doanh nghiệp.
                Dưới đây là cách chương trình dự kiến hoạt động.
              </p>
              <div className="rise flex flex-wrap gap-3" style={order(3)}>
                <Button asChild size="lg" variant="brand" className="shine h-12 px-6 text-base">
                  {/* Thẻ <a>, không prefetch: đường này nhớ đích đến để quay lại sau khi đăng nhập */}
                  <a href={resumeHref("/app/cong-tac-vien")}>Đăng ký trước</a>
                </Button>
                <Button asChild size="lg" variant="outline" className="h-12 bg-card px-6 text-base">
                  <a href="#cach-lam">Xem cách làm</a>
                </Button>
              </div>
              <p className="rise max-w-xl text-sm text-pretty text-muted-foreground" style={order(3)}>
                Cần từ đủ 18 tuổi. Đăng ký trước không bảo đảm được nhận vào chương trình, chưa có mức hoa hồng hay thời
                điểm mở đã cam kết.
              </p>
            </div>
            {fee.showFees ? (
              <div className="rise mx-auto w-full max-w-xl" style={order(3)}>
                <CommissionCalculator
                  ranks={ranks.map(({ name, rate }) => ({ name, rate }))}
                  salary={{
                    monthsMin: fee.proFeeMonthsMin,
                    monthsMax: fee.proFeeMonthsMax,
                    minFeeMillion: fee.proFeeMinMillion,
                  }}
                />
              </div>
            ) : null}
          </div>
        </HeroMotion>
      </section>

      <Section labelledBy="ai-hop">
        <SectionHeading
          center
          id="ai-hop"
          eyebrow="Dành cho ai"
          title="Bạn quen đúng người, bạn làm được"
          description="Không cần mở công ty hay có văn phòng. Thứ cần nhất là bạn hiểu người mình giới thiệu."
        />
        <Personas />
      </Section>

      <ReferralChannels
        inviteHours={headhunt.inviteHours}
        attributionDays={collaborator.attributionDays}
        rates={fee.showFees ? { min: fee.commissionBronze, max: fee.commissionDiamond } : null}
      />

      <Section labelledBy="cach-lam">
        <SectionHeading
          id="cach-lam"
          eyebrow="Cách làm dự kiến"
          title="Bốn bước từ giới thiệu đến nhận tiền"
          description="Bạn tìm người phù hợp, chúng tôi lo phần còn lại."
        />
        <Steps items={STEPS} />
      </Section>

      {fee.showFees ? (
        <>
          <Section labelledBy="vi-du">
            <SectionHeading
              id="vi-du"
              eyebrow="Một ví dụ"
              title="Một lần giới thiệu, từ đầu đến cuối"
              description="Cách chương trình dự kiến diễn ra khi người bạn giới thiệu được nhận."
            />
            <PlacementStory
              fee={example.feeMillion}
              salary={example.salaryMillion}
              rankName={example.rankName}
              rate={example.ratePct}
              installment1Pct={pro.rows[0]!.collectPct}
              firstPayoutPct={pro.rows[0]!.payoutPct}
              guaranteeDays={fee.proGuaranteeDays}
            />
          </Section>

          <Section labelledBy="moc-thanh-toan">
            <SectionHeading
              id="moc-thanh-toan"
              eyebrow="Mốc thu và chi"
              title="Doanh nghiệp trả theo mốc, bạn nhận theo mốc"
              description="Cùng một bảng mốc với trang dành cho doanh nghiệp. Phí thu xong trong tối đa 60 ngày kể từ ngày ứng viên đi làm, hoa hồng chỉ chi sau khi doanh nghiệp đã trả phí của mốc đó."
            />
            <FeeSchedule plans={schedule} example={example} />
          </Section>

          <Section labelledBy="hoa-hong">
            <SectionHeading
              center
              id="hoa-hong"
              eyebrow="Hoa hồng"
              title="Hạng càng cao, hoa hồng càng lớn"
              description="Tính theo phần trăm phí dịch vụ doanh nghiệp trả. Lên hạng cần đủ điểm xếp hạng và đạt kết quả ghi dưới mỗi hạng trong 90 ngày. Các mức là dự kiến, chưa áp dụng."
            />
            <RankLadder ranks={ranks} />
          </Section>
        </>
      ) : null}

      <Section labelledBy="ai-lo-gi">
        <SectionHeading center id="ai-lo-gi" eyebrow="Phân việc" title="Bạn lo tìm người, phần còn lại có chúng tôi" />
        <Duties />
      </Section>

      <Section labelledBy="nguyen-tac">
        <div className="bg-market grid gap-6 rounded-3xl p-6 text-white md:grid-cols-[1fr_1.2fr] md:items-center md:p-10">
          <div className="flex flex-col gap-2">
            <h2 id="nguyen-tac" className="text-3xl font-bold tracking-tight">
              Những điều chúng tôi luôn giữ
            </h2>
            <p className="text-[15px] text-white/85">Người tìm việc được bảo vệ trước tiên.</p>
          </div>
          <ul className="flex flex-col gap-3 text-[15px]">
            {PRINCIPLES.map((t) => (
              <li key={t} className="flex gap-3">
                <Icon icon={CheckmarkCircle02Icon} size={20} className="mt-0.5 shrink-0 text-(--market-accent)" />
                {t}
              </li>
            ))}
          </ul>
        </div>
      </Section>

      <Faq items={faq} />

      <CtaBand
        id="trong-luc-cho"
        title="Trong lúc chờ, xem ai đang cần người"
        description="Xem các vị trí đang tuyển để biết người quen của bạn hợp với việc nào."
      >
        <Button asChild size="lg" variant="brand" className="shine h-12 px-6 text-base">
          <Link href="/viec-lam" prefetch={false}>
            Xem việc đang tuyển
          </Link>
        </Button>
      </CtaBand>
    </div>
  );
}
