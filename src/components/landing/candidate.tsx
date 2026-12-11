import Link from "next/link";
import {
  AiBrain01Icon,
  ArrowRight01Icon,
  File02Icon,
  FileValidationIcon,
  Pdf01Icon,
  Search01Icon,
  SecurityCheckIcon,
  SentIcon,
  SparklesIcon,
  SquareLock02Icon,
  UserIcon,
  ViewIcon,
} from "@hugeicons/core-free-icons";
import { Icon, type IconType } from "@/components/icon";
import { CompanyAvatar } from "@/components/jobs/job-card";
import type { CriterionDemo } from "@/components/landing/cv-criteria";
import { Steps } from "@/components/landing/parts";
import { formatNumber } from "@/lib/format";
import { jobsHref } from "@/lib/jobboard";
import { resumeHref } from "@/lib/resume-path";
import { cn } from "@/lib/utils";
import { CRITERIA_TITLES, type CriterionKey } from "@/server/cv/review";
import type { CompanyStat } from "@/server/jobboard/query";

const STEP_LINK =
  "group/link inline-flex items-center gap-1 rounded-sm font-semibold text-primary outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50";

/** Công ty đang có tin trên trang - số việc đếm từ tin đang hiển thị. */
export function CompanyShowcase({ companies }: { companies: readonly CompanyStat[] }) {
  return (
    <ul className="reveal-grid flex flex-wrap justify-center gap-3">
      {companies.map((c) => (
        <li key={c.slug} className="w-[calc(50%-0.375rem)] sm:w-52">
          <Link
            href={jobsHref({ company: c.slug })}
            prefetch={false}
            className="glow-card lift group flex h-full flex-col items-center gap-3 rounded-3xl border bg-card p-5 text-center outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <CompanyAvatar
              name={c.name}
              logo={c.logo}
              mark={c.mark}
              size={72}
              className="motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-110"
            />
            <span className="text-[15px] leading-snug font-semibold group-hover:text-primary">{c.name}</span>
            <span className="mt-auto rounded-4xl bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
              <span className="tabular">{formatNumber(c.jobCount)}</span> việc đang tuyển
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function StepLink({ href, children, resume }: { href: string; children: string; resume?: boolean }) {
  const body = (
    <>
      {children}
      <Icon
        icon={ArrowRight01Icon}
        size={16}
        className="motion-safe:transition-transform group-hover/link:translate-x-1"
      />
    </>
  );
  // Trang cần đăng nhập đi qua /tiep-tuc: dùng thẻ <a> để không bị tải trước
  return resume ? (
    <a href={href} className={STEP_LINK}>
      {body}
    </a>
  ) : (
    <Link href={href} prefetch={false} className={STEP_LINK}>
      {body}
    </Link>
  );
}

/** Đường đi của người tìm việc, từ lúc tìm đến lúc gửi hồ sơ. */
export function CandidateJourney({ cvReview }: { cvReview: boolean }) {
  const steps = [
    {
      icon: Search01Icon,
      title: "Tìm việc hợp ý",
      text: "Lọc theo tỉnh/thành, ngành nghề, mức lương, kinh nghiệm. Xem dạng danh sách hoặc trên bản đồ.",
      action: <StepLink href="/viec-lam">Tìm việc</StepLink>,
    },
    ...(cvReview
      ? [
          {
            icon: FileValidationIcon,
            title: "Chấm CV của bạn",
            text: "Biết CV đang yếu ở tiêu chí nào và dòng nào nên viết lại trước khi gửi đi.",
            action: (
              <StepLink href={resumeHref("/app/cham-cv")} resume>
                Chấm CV
              </StepLink>
            ),
          },
        ]
      : []),
    {
      icon: SparklesIcon,
      title: "Tạo CV theo tin",
      text: "Bấm “Tạo CV theo việc này” trên tin, kinh nghiệm của bạn được sắp xếp cho khớp vị trí đó.",
      action: (
        <StepLink href={resumeHref("/app/tao-cv")} resume>
          Tạo CV
        </StepLink>
      ),
    },
    {
      icon: SentIcon,
      title: "Gửi cho nhà tuyển dụng",
      text: "Tải CV dạng PDF rồi gửi tới email hoặc đường dẫn ghi trên tin. Bạn quyết định gửi cho ai.",
      action: <StepLink href="/cam-nang">Xem mẹo xin việc</StepLink>,
    },
  ];
  return <Steps items={steps} />;
}

/** Ví dụ cho từng tiêu chí - bám đúng quy tắc chấm trong src/server/cv/review.ts. */
const EXAMPLES: Record<CriterionKey, Omit<CriterionDemo, "key" | "title">> = {
  position: {
    check: "Người đọc có biết ngay bạn muốn làm vị trí nào không.",
    before: "Đầu CV chỉ có họ tên, không ghi vị trí mong muốn.",
    after: "Vị trí mục tiêu ghi đúng như tin tuyển dụng, ví dụ: Chuyên viên Marketing nội dung.",
  },
  relevance: {
    check: "Kỹ năng bạn liệt kê có xuất hiện trong việc bạn đã làm không.",
    before: "Kỹ năng ghi “SEO”, nhưng không công việc hay dự án nào nhắc tới.",
    after: "Viết bài chuẩn SEO cho [trang nào], [bao nhiêu bài mỗi tháng].",
  },
  evidence: {
    check: "Các dòng mô tả có con số để người đọc hình dung quy mô không.",
    before: "Chạy quảng cáo cho cửa hàng.",
    after: "Chạy quảng cáo cho cửa hàng [ngân sách mỗi tháng], trong [bao lâu].",
  },
  outcome: {
    check: "Bạn chỉ kể việc đã làm, hay nói được việc đó mang lại điều gì.",
    before: "Làm nội dung cho fanpage công ty.",
    after: "Làm nội dung cho fanpage công ty, giúp [kết quả bạn tạo ra].",
  },
  positioning: {
    check: "Chức danh, lĩnh vực và bộ kỹ năng có cho thấy rõ thế mạnh của bạn không.",
    before: "Liệt kê 30 kỹ năng thuộc nhiều lĩnh vực khác nhau.",
    after: "Giữ 5-15 kỹ năng mạnh nhất, tối đa 3 lĩnh vực.",
  },
  language: {
    check: "Câu có gọn, rõ không: mở đầu chung chung, xưng “tôi”, quá dài, dấu câu thừa.",
    before: "Tôi phụ trách hỗ trợ các công việc của phòng!!!",
    after: "Hỗ trợ phòng kinh doanh, cụ thể là [việc bạn trực tiếp làm].",
  },
};

export const CRITERIA_DEMOS: CriterionDemo[] = (Object.keys(CRITERIA_TITLES) as CriterionKey[]).map((key) => ({
  key,
  title: CRITERIA_TITLES[key],
  ...EXAMPLES[key],
}));

type Node = { icon: IconType; title: string; text: string };

const AI_SEES: Node[] = [
  { icon: File02Icon, title: "Mô tả công việc", text: "Tin bạn chọn hoặc đoạn bạn dán vào" },
  { icon: SecurityCheckIcon, title: "Che thông tin liên hệ", text: "Email, số điện thoại trong tin bị che" },
  { icon: AiBrain01Icon, title: "AI đọc yêu cầu", text: "Chọn ra tiêu chí và gợi ý bố cục CV" },
];
const AI_NEVER_SEES: Node[] = [
  { icon: UserIcon, title: "Hồ sơ của bạn", text: "Họ tên, liên hệ, kinh nghiệm, học vấn" },
  { icon: SquareLock02Icon, title: "Ở lại trên máy chủ", text: "Không gửi cho nhà cung cấp AI" },
  { icon: Pdf01Icon, title: "Ghép thành CV", text: "Ghép vào sau khi AI trả kết quả, xuất PDF" },
];

function Lane({ nodes, label, icon, safe }: { nodes: Node[]; label: string; icon: IconType; safe?: boolean }) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4 rounded-3xl border bg-card p-5 md:p-7",
        safe && "border-primary/50 bg-linear-to-br from-primary/8 to-brand-blue/8",
      )}
    >
      <h3
        className={cn(
          "inline-flex w-fit items-center gap-2 rounded-4xl px-3 py-1.5 text-sm font-semibold",
          safe ? "bg-primary text-primary-foreground" : "bg-muted",
        )}
      >
        <Icon icon={icon} size={17} />
        {label}
      </h3>
      <ol className="flex flex-col gap-7 md:flex-row md:gap-12">
        {nodes.map((n, i) => (
          <li
            key={n.title}
            className="relative flex flex-col items-center gap-2 rounded-2xl border bg-card p-4 text-center md:flex-1 md:basis-0"
          >
            {/* Đường nối với ô trước: nằm giữa hai ô, dọc trên điện thoại, ngang trên màn rộng */}
            {i > 0 ? <span aria-hidden className="flow-line absolute -top-7 left-1/2 md:top-1/2 md:-left-12" /> : null}
            <span className="flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <Icon icon={n.icon} size={22} />
            </span>
            <span className="text-[15px] font-semibold">{n.title}</span>
            <span className="text-sm text-muted-foreground">{n.text}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Sơ đồ ranh giới dữ liệu khi tạo CV: AI chỉ thấy tin tuyển dụng, không thấy hồ sơ. */
export function PrivacyFlow() {
  return (
    <div className="grid gap-3">
      <Lane nodes={AI_SEES} label="AI được thấy" icon={ViewIcon} />
      <Lane nodes={AI_NEVER_SEES} label="AI không bao giờ thấy" icon={SquareLock02Icon} safe />
    </div>
  );
}
