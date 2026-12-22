import Link from "next/link";
import { InformationCircleIcon, PaintBoardIcon } from "@hugeicons/core-free-icons";
import { PageHeader, Panel } from "@/components/page";
import { ClearResume } from "@/components/clear-resume";
import { Icon } from "@/components/icon";
import { requireUser } from "@/server/auth/session";
import { getSetting } from "@/server/settings";
import { getJobBySlug } from "@/server/jobboard";
import { jobToJdText } from "@/lib/job-export";
import { isTemplateIdShape } from "@/lib/cv-template-library";
import { getTemplate } from "@/server/cv/templates-repo";
import { Button } from "@/components/ui/button";
import { Stepper } from "../_components/stepper";
import { JdForm } from "../_components/jd-form";

export const metadata = { title: "Tạo CV" };

export default async function CreateCvPage({
  searchParams,
}: {
  searchParams: Promise<{ viec?: string | string[]; mau?: string | string[] }>;
}) {
  const viewer = await requireUser();
  const [ai, { viec, mau }] = await Promise.all([getSetting("ai"), searchParams]);
  // ?mau=<mã mẫu>: mẫu chọn từ thư viện mẫu CV, chỉ nhận mẫu đang bật (máy chủ kiểm tra lại khi gửi JD)
  const picked = isTemplateIdShape(mau) ? await getTemplate(mau) : null;
  const template = picked?.isActive ? picked : null;
  const clearHref = typeof viec === "string" ? `/app/tao-cv?viec=${encodeURIComponent(viec)}` : "/app/tao-cv";
  // ?viec=<slug tin tuyển dụng>: điền sẵn mô tả của tin đó
  const job = typeof viec === "string" && /^[a-z0-9-]{1,140}$/.test(viec) ? await getJobBySlug(viec) : null;
  return (
    <>
      <ClearResume />
      <PageHeader
        title="Tạo CV mới"
        description={
          job
            ? `Đã điền sẵn mô tả của tin "${job.title}" tại ${job.company.name}. Bạn kiểm tra rồi bấm phân tích.`
            : "Gửi JD để hệ thống phân tích tiêu chí tuyển dụng."
        }
      />
      <Stepper current={1} />
      {template ? (
        <section
          role="note"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm"
        >
          <p className="flex items-start gap-2.5">
            <Icon icon={PaintBoardIcon} size={20} className="mt-0.5 shrink-0 text-primary" />
            <span>
              Mẫu đã chọn: <span className="font-semibold">{template.name}</span>. Sau khi phân tích JD, mẫu này được
              chọn sẵn ở bước 2, bạn vẫn đổi được.
            </span>
          </p>
          <span className="flex gap-2">
            <Button asChild variant="outline" size="sm">
              <Link prefetch={false} href="/app/mau-cv">
                Đổi mẫu
              </Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link prefetch={false} href={clearHref}>
                Bỏ chọn
              </Link>
            </Button>
          </span>
        </section>
      ) : typeof mau === "string" ? (
        <p role="note" className="rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          Mẫu CV này không còn khả dụng. Bạn chọn mẫu khác ở{" "}
          <Link prefetch={false} href="/app/mau-cv" className="font-semibold text-primary underline underline-offset-4">
            thư viện mẫu CV
          </Link>{" "}
          hoặc cứ gửi JD, hệ thống sẽ gợi ý mẫu.
        </p>
      ) : null}
      {typeof viec === "string" && !job ? (
        <p role="note" className="rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          Tin tuyển dụng này không còn hiển thị. Bạn dán mô tả công việc vào ô bên dưới nhé.
        </p>
      ) : null}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Panel title="Mô tả công việc" description="Dán nội dung, tải file hoặc ảnh chụp tin tuyển dụng.">
          <JdForm
            key={job?.slug ?? "moi"}
            maxChars={ai.maxJdChars}
            initialText={job ? jobToJdText(job).slice(0, ai.maxJdChars) : ""}
            jobSlug={job?.slug}
            templateId={template?.id}
          />
        </Panel>
        <div className="flex flex-col gap-5">
          {!viewer.hasProfile ? (
            <section className="flex gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-5 text-sm">
              <Icon icon={InformationCircleIcon} size={20} className="mt-0.5 text-warning-foreground" />
              <p>
                Đây là CV đầu tiên của bạn. Sau khi phân tích JD, bạn sẽ{" "}
                <Link href="/app/ho-so?lan-dau=1" className="font-semibold text-primary">
                  nhập hồ sơ
                </Link>{" "}
                một lần - từ lần sau hệ thống tự lấy.
              </p>
            </section>
          ) : null}
          <Panel title="Mẹo để CV khớp hơn">
            <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-muted-foreground">
              <li>Dán đầy đủ phần yêu cầu và mô tả công việc, không chỉ tiêu đề.</li>
              <li>Mỗi JD nên tạo một CV riêng để nhấn đúng tiêu chí.</li>
              <li>Hồ sơ càng chi tiết (kết quả cụ thể, công cụ đã dùng), CV càng khớp.</li>
            </ul>
          </Panel>
        </div>
      </div>
    </>
  );
}
