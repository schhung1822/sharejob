import Link from "next/link";
import { ArrowRight01Icon, ClipboardIcon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import type { AccountRole } from "@/lib/account-role";
import { SURVEY_PATH } from "@/lib/survey";
import { surveyReminder } from "@/server/survey/repo";

const TEXT: Record<AccountRole, { title: string; text: string }> = {
  CANDIDATE: {
    title: "Cho chúng tôi biết bạn cần việc gì",
    text: "Vài câu hỏi ngắn (khoảng 2 phút) để gợi ý việc phù hợp với bạn.",
  },
  EMPLOYER: {
    title: "Cho chúng tôi biết nhu cầu tuyển dụng",
    text: "Vài câu hỏi ngắn (khoảng 2 phút) để hiểu công ty bạn đang cần gì.",
  },
  COLLABORATOR: {
    title: "Cho chúng tôi biết về bạn",
    text: "Vài câu hỏi ngắn (khoảng 2 phút) để chuẩn bị chương trình cộng tác viên cho đúng người.",
  },
};

/** Nhắc ở trang đầu khu khi có câu hỏi mà người dùng chưa trả lời xong (đã bấm "Để sau" cũng nhắc lại). */
export async function SurveyReminder({
  userId,
  role,
  hasRole,
}: {
  userId: string;
  role: AccountRole;
  hasRole: boolean;
}) {
  // Quản trị viên xem thử khu không phải của mình: không nhắc
  if (!hasRole) return null;
  // Banner chỉ là lời nhắc: lỗi đọc dữ liệu thì bỏ qua, không làm hỏng cả trang đầu khu
  const state = await surveyReminder(userId, role).catch(() => "none" as const);
  if (state !== "todo") return null;
  const { title, text } = TEXT[role];
  return (
    <section
      aria-label="Khảo sát"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/5 px-4 py-3.5 md:px-5"
    >
      <div className="flex min-w-0 items-start gap-3">
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Icon icon={ClipboardIcon} size={18} />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="font-semibold">{title}</p>
          <p className="text-sm text-muted-foreground">{text}</p>
        </div>
      </div>
      <Button asChild variant="outline" size="sm" className="max-md:h-10">
        <Link href={SURVEY_PATH[role]} prefetch={false}>
          Trả lời khảo sát <Icon icon={ArrowRight01Icon} />
        </Link>
      </Button>
    </section>
  );
}
