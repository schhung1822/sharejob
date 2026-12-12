import Link from "next/link";
import { ArrowRight01Icon, File01Icon, PaintBoardIcon, SparklesIcon, UserIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { CRITERIA_DEMOS, PrivacyFlow } from "@/components/landing/candidate";
import { Controls, FillExample, ReadMore, TemplateGroups, UseCases } from "@/components/landing/cv-ai";
import { CvCriteria } from "@/components/landing/cv-criteria";
import { CvFolderShowcase } from "@/components/landing/cv-folder";
import { HeroTiles } from "@/components/landing/hero-backgrounds";
import { HeroMotion } from "@/components/landing/hero-motion";
import { CtaBand, Eyebrow, Faq, Section, SectionHeading, Steps, type FaqItem } from "@/components/landing/parts";
import { ScrollProgress, order } from "@/components/landing/effects";
import { cvSharingFaqAnswer } from "@/lib/job-application";
import { resumeHref } from "@/lib/resume-path";
import { getSetting } from "@/server/settings";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Tạo CV bằng AI",
  description:
    "Dán JD, chọn mẫu và tạo CV phù hợp vị trí ứng tuyển. AI chỉ đọc JD, không nhận dữ liệu cá nhân của bạn.",
};

const STEPS = [
  {
    icon: File01Icon,
    title: "Dán JD",
    text: "Dán mô tả công việc hoặc tạo CV ngay từ một tin trên trang. Hệ thống tự che thông tin liên hệ trong JD.",
  },
  {
    icon: SparklesIcon,
    title: "AI phân tích",
    text: "AI xác định tiêu chí, từ khoá ATS và gợi ý mẫu CV, màu sắc hợp vị trí.",
  },
  {
    icon: UserIcon,
    title: "Ghép hồ sơ thật",
    text: "Hệ thống chọn và sắp xếp kinh nghiệm thật của bạn cho khớp JD - trên máy chủ, không qua AI.",
  },
  {
    icon: PaintBoardIcon,
    title: "Xem trước & tải",
    text: "Chọn câu tóm tắt, chỉnh sửa trực tiếp, tải PDF.",
  },
];

const faqItems = (applicationsEnabled: boolean): FaqItem[] => [
  {
    q: "Tạo CV bằng AI có mất phí không?",
    a: "Không. Người tìm việc dùng miễn phí. Nếu ai đó đòi bạn đóng tiền để được tạo CV hay nhận việc, đừng chuyển.",
  },
  {
    q: "AI có đọc thông tin cá nhân của tôi không?",
    a: "Không. AI chỉ nhận nội dung JD đã che email, số điện thoại. Họ tên, liên hệ, kinh nghiệm, học vấn của bạn ở lại trên máy chủ và chỉ được ghép vào CV sau khi AI trả kết quả.",
  },
  {
    q: "AI có tự thêm kinh nghiệm không có thật vào CV không?",
    a: "Không. AI chỉ viết câu khung có chỗ trống. Mọi dữ kiện trong CV lấy từ hồ sơ bạn nhập, và hệ thống từ chối kết quả có dữ kiện lạ. Nếu JD cần điều bạn chưa có, hệ thống nhắc bạn chứ không tự thêm.",
  },
  {
    q: "Thông tin nào tôi để trống thì sao?",
    a: "Câu hoặc mục dùng thông tin đó được bỏ đi, hệ thống không điền chữ thay thế. CV của bạn chỉ có những gì bạn đã khai.",
  },
  {
    q: "Có bao nhiêu mẫu CV, tôi có tự chọn được không?",
    a: "Có hơn 20 mẫu, chia theo phong cách, ngành nghề, chuẩn quốc tế và cấp bậc. AI gợi ý mẫu và màu hợp với vị trí, bạn luôn được đổi sang mẫu khác.",
  },
  {
    q: "Tôi tạo được nhiều CV không?",
    a: "Được. Hồ sơ nhập một lần, mỗi tin tuyển dụng bạn dán vào cho ra một CV riêng. Từ lần thứ hai, hệ thống tự lấy hồ sơ đã lưu và cho bạn sửa nhanh trước khi tạo.",
  },
  {
    q: "Bạn có gửi CV của tôi cho nhà tuyển dụng không?",
    a: cvSharingFaqAnswer(applicationsEnabled),
  },
  {
    q: "Tôi xoá dữ liệu bằng cách nào?",
    a: "Vào trang Quyền dữ liệu của tôi để xem, tải về, sửa hoặc yêu cầu xoá tài khoản. Khi xoá, hồ sơ, file CV và token của bạn bị xoá hẳn.",
  },
  {
    q: "Tôi có bắt buộc đưa ảnh vào CV không?",
    a: "Không. Ảnh chân dung là tuỳ chọn. Hệ thống cũng không thu số CCCD, hộ chiếu hay thông tin nhạy cảm khác.",
  },
];

/** Trang giới thiệu tính năng tạo CV theo JD. */
export default async function CvAiPage() {
  const [site, review, jobs] = await Promise.all([getSetting("site"), getSetting("cvReview"), getSetting("jobs")]);
  const cvReview = review.enabled;

  return (
    <div className="flex flex-col gap-16 md:gap-24">
      <ScrollProgress />

      <section aria-labelledby="hero-title" className="relative isolate">
        <HeroMotion>
          <HeroTiles />
          <div className="mx-auto grid w-full max-w-page items-center gap-10 px-4 pt-8 pb-14 md:px-6 md:pt-14 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col items-start gap-5">
              <div className="rise">
                <Eyebrow dot>AI chỉ đọc JD · không nhận dữ liệu cá nhân của bạn</Eyebrow>
              </div>
              <h1
                id="hero-title"
                className="rise text-4xl font-bold tracking-tight text-balance md:text-5xl xl:text-6xl"
                style={order(1)}
              >
                {site.tagline}
              </h1>
              <p className="rise max-w-xl text-base text-pretty text-muted-foreground md:text-lg" style={order(2)}>
                Dán JD, chọn mẫu - hệ thống sắp xếp kinh nghiệm thật của bạn cho khớp vị trí ứng tuyển. Không bịa thêm
                bất cứ điều gì.
              </p>
              <div className="rise flex flex-wrap gap-3" style={order(3)}>
                <Button asChild variant="brand" size="lg" className="shine h-12 px-6 text-base">
                  <a href={resumeHref("/app/tao-cv")}>
                    Tạo CV ngay <Icon icon={ArrowRight01Icon} />
                  </a>
                </Button>
                <Button asChild variant="outline" size="lg" className="h-12 bg-card px-6 text-base">
                  <Link href="#cach-hoat-dong">Xem cách hoạt động</Link>
                </Button>
              </div>
              <ul className="rise flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground" style={order(4)}>
                {["Miễn phí cho người tìm việc", "Hơn 20 mẫu CV", "Xoá dữ liệu bất cứ lúc nào"].map((t) => (
                  <li key={t} className="flex items-center gap-2">
                    <span aria-hidden className="size-1.5 rounded-full bg-brand-green" />
                    {t}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rise min-w-0" style={order(3)}>
              <CvFolderShowcase />
            </div>
          </div>
        </HeroMotion>
      </section>

      <Section labelledBy="cach-hoat-dong">
        <SectionHeading
          center
          id="cach-hoat-dong"
          eyebrow="Cách hoạt động"
          title="4 bước, vài phút"
          description="Lần đầu bạn nhập hồ sơ một lần. Từ lần sau hệ thống tự lấy để tạo CV."
        />
        <Steps items={STEPS} />
      </Section>

      <Section labelledBy="vi-du-ghep">
        <SectionHeading
          center
          id="vi-du-ghep"
          eyebrow="Ví dụ cách ghép"
          title="AI viết khung, hồ sơ thật điền vào"
          description="Mỗi câu trong CV đi qua ba bước. Dữ kiện của bạn không bao giờ rời máy chủ."
        />
        <FillExample />
      </Section>

      <Section labelledBy="quyen-rieng-tu">
        <SectionHeading
          center
          id="quyen-rieng-tu"
          eyebrow="Quyền riêng tư"
          title="AI giúp viết CV, nhưng không biết bạn là ai"
          description="AI chỉ đọc yêu cầu của công việc. Thông tin của bạn được ghép vào sau, ngay trên máy chủ."
        />
        <PrivacyFlow />
        <p className="text-center text-sm text-muted-foreground">
          <Link href="/chinh-sach-ai" className="inline-flex items-center gap-1 font-semibold text-primary">
            Đọc Thông báo sử dụng AI <Icon icon={ArrowRight01Icon} size={16} />
          </Link>
        </p>
      </Section>

      <Section labelledBy="mau-cv">
        <SectionHeading
          id="mau-cv"
          eyebrow="Mẫu CV"
          title="Hơn 20 mẫu, hợp từng vị trí"
          description="Chọn theo phong cách, ngành nghề hoặc chuẩn của nước bạn ứng tuyển."
        />
        <TemplateGroups />
      </Section>

      {cvReview ? (
        <Section labelledBy="cham-cv">
          <div className="bg-market flex flex-col gap-6 rounded-3xl p-5 text-white md:p-8">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div className="flex flex-col items-start gap-2">
                <p className="rounded-4xl bg-white/15 px-3 py-1 text-xs font-semibold">Miễn phí · không dùng AI</p>
                <h2 id="cham-cv" className="text-2xl font-bold tracking-tight text-balance md:text-3xl">
                  Tạo xong, chấm lại CV theo 6 tiêu chí
                </h2>
                <p className="max-w-xl text-[15px] text-white/85">
                  Hệ thống soi CV của bạn theo quy tắc, chỉ ra chỗ nên sửa mà không tự điền số liệu thay bạn.
                </p>
              </div>
              <Button
                asChild
                size="lg"
                className="shine h-12 w-fit bg-white px-6 text-base text-(--market-from) hover:bg-white/90 focus-visible:ring-white/60"
              >
                <a href={resumeHref("/app/cham-cv")}>
                  Chấm CV của tôi <Icon icon={ArrowRight01Icon} />
                </a>
              </Button>
            </div>
            <CvCriteria items={CRITERIA_DEMOS} />
          </div>
        </Section>
      ) : null}

      <Section labelledBy="danh-cho-ai">
        <SectionHeading center id="danh-cho-ai" eyebrow="Dành cho ai" title="Dùng khi bạn cần một CV khớp đúng tin" />
        <UseCases />
      </Section>

      <Section labelledBy="quyen-cua-ban">
        <SectionHeading
          id="quyen-cua-ban"
          eyebrow="Bạn nắm quyền"
          title="Chỉnh, tải và xoá khi bạn muốn"
          description="Nội dung được hỗ trợ bởi AI, bạn nên đọc lại CV trước khi nộp."
        />
        <Controls />
      </Section>

      <Section labelledBy="doc-them">
        <SectionHeading
          id="doc-them"
          eyebrow="Đọc thêm"
          title="Viết CV tốt hơn"
          action={
            <Button asChild variant="outline" className="bg-card">
              <Link href="/cam-nang" prefetch={false}>
                Xem cẩm nang <Icon icon={ArrowRight01Icon} />
              </Link>
            </Button>
          }
        />
        <ReadMore />
      </Section>

      <Faq items={faqItems(jobs.applicationsEnabled)} />

      <CtaBand
        id="bat-dau-tao-cv"
        title="Sẵn sàng cho vị trí tiếp theo?"
        description="Đăng nhập bằng Google, đồng ý điều khoản và bắt đầu."
      >
        <Button asChild variant="brand" size="lg" className="shine h-12 px-6 text-base">
          <a href={resumeHref("/app/tao-cv")}>Bắt đầu miễn phí</a>
        </Button>
        <Button asChild variant="outline" size="lg" className="h-12 bg-card px-6 text-base">
          <Link href="/viec-lam" prefetch={false}>
            Tìm việc làm
          </Link>
        </Button>
      </CtaBand>
    </div>
  );
}
