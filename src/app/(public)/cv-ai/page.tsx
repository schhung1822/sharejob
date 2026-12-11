import Link from "next/link";
import {
  CheckmarkCircle02Icon,
  Delete02Icon,
  File01Icon,
  PaintBoardIcon,
  SecurityCheckIcon,
  SparklesIcon,
  UserIcon,
  ArrowRight01Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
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
    text: "Dán mô tả công việc hoặc tải file JD. Hệ thống tự che thông tin liên hệ trong JD.",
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
  { icon: PaintBoardIcon, title: "Xem trước & tải", text: "Chọn câu tóm tắt, chỉnh sửa trực tiếp, tải PDF chuẩn ATS." },
];

/** Trang giới thiệu tính năng tạo CV theo JD (trước đây là trang chủ). */
export default async function CvAiPage() {
  const site = await getSetting("site");
  return (
    <div className="flex flex-col gap-24 px-5 pt-14 md:pt-20">
      <section className="mx-auto flex max-w-4xl flex-col items-center gap-6 text-center">
        <span className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-sm font-medium">
          <Icon icon={SecurityCheckIcon} className="text-success-foreground" /> AI chỉ đọc JD - không nhận dữ liệu cá
          nhân của bạn
        </span>
        <h1 className="text-4xl font-semibold tracking-tight text-balance md:text-6xl">{site.tagline}</h1>
        <p className="max-w-2xl text-lg text-pretty text-muted-foreground">
          Dán JD, chọn mẫu - hệ thống sắp xếp kinh nghiệm thật của bạn cho khớp vị trí ứng tuyển. Không bịa thêm bất cứ
          điều gì.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Button asChild variant="brand" size="lg" className="h-12 px-6 text-base">
            <Link href="/dang-nhap">
              Tạo CV ngay <Icon icon={ArrowRight01Icon} />
            </Link>
          </Button>
          <Button asChild variant="outline" size="lg" className="h-12 px-6 text-base">
            <Link href="#cach-hoat-dong">Xem cách hoạt động</Link>
          </Button>
        </div>
      </section>

      <section id="cach-hoat-dong" className="mx-auto flex w-full max-w-6xl scroll-mt-28 flex-col gap-8">
        <div className="reveal flex flex-col gap-2 text-center">
          <h2 className="text-3xl font-semibold tracking-tight">4 bước, vài phút</h2>
          <p className="text-muted-foreground">Lần đầu bạn nhập hồ sơ một lần. Từ lần sau hệ thống tự lấy để tạo CV.</p>
        </div>
        <ol className="reveal-grid grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex flex-col gap-3 rounded-2xl border bg-card p-6">
              <span className="flex size-10 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Icon icon={s.icon} size={20} />
              </span>
              <p className="font-mono text-xs text-muted-foreground">Bước {i + 1}</p>
              <h3 className="text-lg font-semibold">{s.title}</h3>
              <p className="text-sm text-muted-foreground">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section
        id="quyen-rieng-tu"
        className="reveal-grid mx-auto grid w-full max-w-6xl scroll-mt-28 gap-6 md:grid-cols-2"
      >
        <div data-from="left" className="flex flex-col gap-4 rounded-3xl border bg-card p-8">
          <h2 className="text-2xl font-semibold tracking-tight">Dữ liệu của bạn ở lại với bạn</h2>
          <ul className="flex flex-col gap-3 text-[15px]">
            {[
              "AI chỉ nhận nội dung JD đã che thông tin liên hệ.",
              "Họ tên, email, số điện thoại, trường học, kinh nghiệm được mã hoá và chỉ ghép vào CV trên máy chủ của chúng tôi.",
              "Không bán dữ liệu, không gửi hồ sơ cho nhà tuyển dụng.",
              "Xem, tải về, sửa hoặc xoá dữ liệu bất cứ lúc nào.",
            ].map((t) => (
              <li key={t} className="flex gap-3">
                <Icon icon={CheckmarkCircle02Icon} size={20} className="mt-0.5 text-success-foreground" />
                {t}
              </li>
            ))}
          </ul>
        </div>
        <div data-from="right" className="flex flex-col gap-4 rounded-3xl border bg-card p-8">
          <h2 className="text-2xl font-semibold tracking-tight">Không bịa kinh nghiệm</h2>
          <p className="text-[15px] text-muted-foreground">
            AI chỉ viết câu khung với chỗ trống. Mọi dữ kiện - chức danh, số năm, công ty, kỹ năng - đều lấy từ hồ sơ
            bạn nhập. Nếu JD cần điều bạn chưa có, hệ thống nhắc bạn - không tự thêm vào CV.
          </p>
          <div className="rounded-2xl bg-muted p-4 font-mono text-sm">
            {"{{derived.yearsTotal}}"} năm kinh nghiệm {"{{derived.topFieldLabel}}"}, thế mạnh{" "}
            {"{{derived.matchedSkills.0}}"}.
          </div>
          <Link href="/chinh-sach-ai" className="inline-flex items-center gap-1 text-sm font-semibold text-primary">
            Đọc Thông báo sử dụng AI <Icon icon={ArrowRight01Icon} />
          </Link>
        </div>
      </section>

      <section className="reveal mx-auto flex w-full max-w-4xl flex-col items-center gap-5 rounded-3xl border bg-card px-6 py-12 text-center">
        <h2 className="text-3xl font-semibold tracking-tight">Sẵn sàng cho vị trí tiếp theo?</h2>
        <p className="text-muted-foreground">Đăng nhập bằng Google, đồng ý điều khoản và bắt đầu.</p>
        <Button asChild variant="brand" size="lg" className="h-12 px-6 text-base">
          <Link href="/dang-nhap">Bắt đầu miễn phí</Link>
        </Button>
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Icon icon={Delete02Icon} /> Xoá tài khoản và dữ liệu bất cứ lúc nào
        </p>
      </section>
    </div>
  );
}
