import Link from "next/link";
import { InformationCircleIcon } from "@hugeicons/core-free-icons";
import { PageHeader, Panel } from "@/components/page";
import { Icon } from "@/components/icon";
import { requireUser } from "@/server/auth/session";
import { getSetting } from "@/server/settings";
import { Stepper } from "../_components/stepper";
import { JdForm } from "../_components/jd-form";

export const metadata = { title: "Tạo CV" };

export default async function CreateCvPage() {
  const viewer = await requireUser();
  const ai = await getSetting("ai");
  return (
    <>
      <PageHeader title="Tạo CV mới" description="Gửi JD để hệ thống phân tích tiêu chí tuyển dụng." />
      <Stepper current={1} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Panel title="Mô tả công việc" description="Dán nội dung, tải file hoặc ảnh chụp tin tuyển dụng.">
          <JdForm maxChars={ai.maxJdChars} />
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
