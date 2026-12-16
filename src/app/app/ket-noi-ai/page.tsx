import Link from "next/link";
import {
  AiNetworkIcon,
  Briefcase01Icon,
  Building03Icon,
  CheckListIcon,
  InformationCircleIcon,
  LayoutTable01Icon,
  LockKeyIcon,
  SecurityCheckIcon,
  SparklesIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { requireUser } from "@/server/auth/session";
import { getSetting } from "@/server/settings";
import { EmptyState, PageHeader, Panel } from "@/components/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { loadConnectPage } from "./data";
import { ConnectProvider } from "./connect-client";
import { EmailStep, PhoneStep } from "@/components/verification/verify-client";
import { HeaderAction, KeyStep } from "./key-client";
import { ConnectGuide } from "./guide-client";

export const metadata = { title: "Kết nối AI" };
export const dynamic = "force-dynamic";

const DESCRIPTION =
  "Dùng Claude, ChatGPT, Gemini của riêng bạn để sửa CV với tri thức tuyển dụng do chúng tôi biên soạn.";

type StepState = "done" | "active" | "locked";

function Step({
  n,
  state,
  title,
  description,
  optional,
  last,
  children,
}: {
  n: number;
  state: StepState;
  title: string;
  description: React.ReactNode;
  optional?: boolean;
  last?: boolean;
  children: React.ReactNode;
}) {
  return (
    <li className="relative flex gap-4 pb-7 last:pb-0" aria-current={state === "active" ? "step" : undefined}>
      {!last ? (
        <span
          aria-hidden
          className={cn(
            "absolute top-10 bottom-2 left-4 w-0.5 -translate-x-1/2 rounded-full",
            state === "done" ? "bg-success/40" : "bg-border",
          )}
        />
      ) : null}
      <span
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-full text-[13px] font-bold",
          state === "done" && "bg-success/15 text-success-foreground",
          state === "active" && "bg-brand-gradient text-white",
          state === "locked" && "bg-muted text-muted-foreground",
        )}
      >
        {state === "done" ? <Icon icon={Tick02Icon} size={16} /> : n}
        <span className="sr-only">{state === "done" ? " - đã xong" : state === "locked" ? " - chưa mở" : ""}</span>
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-3 pt-1">
        <div className="flex flex-col gap-0.5">
          <h3
            className={cn(
              "flex flex-wrap items-center gap-2 font-semibold",
              state === "locked" && "text-muted-foreground",
            )}
          >
            {title}
            {optional ? (
              <Badge variant="secondary" className="h-5 px-2 text-[11px]">
                Không bắt buộc
              </Badge>
            ) : null}
          </h3>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        {children}
      </div>
    </li>
  );
}

function Bullet({ icon, children }: { icon: typeof SparklesIcon; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Icon icon={icon} />
      </span>
      <span className="min-w-0 pt-1.5 text-sm">{children}</span>
    </li>
  );
}

export default async function ConnectAiPage() {
  const viewer = await requireUser();
  const mcp = await getSetting("mcp");

  if (!mcp.enabled) {
    return (
      <>
        <PageHeader title="Kết nối AI" description={DESCRIPTION} />
        <Panel>
          <EmptyState
            icon={AiNetworkIcon}
            title="Tính năng đang tạm tắt"
            description="Kết nối AI đang được bảo trì hoặc chưa mở. Bạn quay lại sau nhé."
            action={
              <Button asChild variant="outline" size="lg">
                <Link href="/app">Về trang chủ</Link>
              </Button>
            }
          />
        </Panel>
      </>
    );
  }

  const [d, site, company, knowledge] = await Promise.all([
    loadConnectPage(viewer.id),
    getSetting("site"),
    getSetting("company"),
    getSetting("knowledge"),
  ]);
  const { status } = d;
  const emailOk = status.emailVerified || !d.requireEmail;
  const liveKeys = d.keys.filter((k) => k.state !== "revoked");
  const activeKey = d.keys.find((k) => k.state === "active") ?? null;
  const expiredKey = d.keys.find((k) => k.state === "expired") ?? null;
  const suspended = d.keys.some((k) => k.state === "suspended");
  const canCreate = !suspended && liveKeys.filter((k) => k.state !== "suspended").length < d.maxKeys;

  const emailState: StepState = status.emailVerified ? "done" : "active";
  const phoneState: StepState = status.phoneVerified ? "done" : emailOk ? "active" : "locked";
  const keyState: StepState = activeKey ? "done" : d.eligible ? "active" : "locked";

  return (
    <ConnectProvider primaryKeyId={activeKey?.id ?? null}>
      <PageHeader
        title="Kết nối AI"
        description={DESCRIPTION}
        action={
          <HeaderAction
            eligible={d.eligible}
            canCreate={canCreate}
            copyKeyId={activeKey?.id ?? null}
            regenerateKeyId={!activeKey && expiredKey ? expiredKey.id : null}
          />
        }
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <Panel
            title="Các bước kết nối"
            description="Xác minh email và số điện thoại một lần, rồi tạo khoá MCP để dán vào ứng dụng AI."
          >
            <ol id="cac-buoc" className="flex scroll-mt-24 flex-col">
              <Step
                n={1}
                state={emailState}
                title="Xác minh email"
                optional={!d.requireEmail}
                description={
                  status.emailVerified
                    ? "Email đăng nhập của bạn đã được xác minh."
                    : `Chúng tôi gửi mã ${d.otpLength} số tới email đăng nhập của bạn.`
                }
              >
                <EmailStep
                  verified={status.emailVerified}
                  masked={status.emailMasked}
                  pending={status.emailPending}
                  otpLength={d.otpLength}
                />
              </Step>
              <Step
                n={2}
                state={phoneState}
                title="Xác minh số điện thoại"
                optional={!d.requirePhone}
                description="Mã gửi qua tin nhắn Zalo (ZNS). Số này chỉ dùng để xác minh và bảo đảm mỗi số một tài khoản - không hiện trên CV, không gửi cho AI, không dùng để gửi tin quảng cáo."
              >
                <PhoneStep
                  verified={status.phoneVerified}
                  masked={status.phoneMasked}
                  pending={status.phonePending}
                  suggestedPhone={d.suggestedPhone}
                  otpLength={d.otpLength}
                  companyName={company.name}
                  requirePhone={d.requirePhone}
                />
              </Step>
              <Step
                n={3}
                state={keyState}
                title="Tạo khoá MCP"
                last
                description={
                  d.maxKeys > 1
                    ? `Mỗi tài khoản có tối đa ${d.maxKeys} khoá. Khoá nằm trong URL kết nối - giữ như mật khẩu.`
                    : "Mỗi tài khoản có 1 khoá. Khoá nằm trong URL kết nối - giữ như mật khẩu."
                }
              >
                <KeyStep
                  keys={d.keys}
                  endpoint={d.endpoint}
                  eligible={d.eligible}
                  canCreate={canCreate}
                  supportEmail={company.email}
                />
              </Step>
            </ol>
          </Panel>

          <Panel title="Hướng dẫn kết nối" description="Chọn ứng dụng AI bạn đang dùng và làm theo vài bước ngắn.">
            <ConnectGuide siteName={site.name} />
          </Panel>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <Panel
            title="AI của bạn nhận được gì"
            description={
              knowledge.autoPublish
                ? "Tri thức tuyển dụng tham khảo."
                : "Tri thức tuyển dụng tham khảo, được biên tập viên duyệt trước khi xuất bản."
            }
          >
            <ul className="flex flex-col gap-3">
              <Bullet icon={CheckListIcon}>Tiêu chí tuyển dụng theo ngành, vị trí, công ty - xếp hạng 1-5 sao</Bullet>
              <Bullet icon={Building03Icon}>Đặc điểm công ty, văn hoá và quy trình tuyển dụng</Bullet>
              <Bullet icon={LayoutTable01Icon}>Bố cục CV chuẩn theo vị trí và cấp bậc, mẫu CV gợi ý</Bullet>
              <Bullet icon={Briefcase01Icon}>
                Phân tích JD bạn dán vào: so khớp với kho tri thức, không lưu JD, không gọi AI của chúng tôi
              </Bullet>
            </ul>
          </Panel>

          <Panel title="An toàn và quyền riêng tư">
            <ul className="flex flex-col gap-3">
              <Bullet icon={SecurityCheckIcon}>
                MCP <strong className="font-semibold">không đọc hồ sơ hay CV</strong> của bạn và không lưu nội dung ứng
                dụng AI gửi tới (JD, câu hỏi). Hệ thống {mcp.trackJobInterest ? "" : "chỉ "}ghi nhật ký kỹ thuật: thời
                điểm, công cụ được gọi, tên ứng dụng AI, địa chỉ IP đã băm - lưu {formatNumber(mcp.logRetentionDays)}{" "}
                ngày.
              </Bullet>
              {mcp.trackJobInterest ? (
                <Bullet icon={Briefcase01Icon}>
                  Khi bạn tra cứu qua Kết nối AI, hệ thống ghi nhận ngành, vị trí, công ty, khu vực và cấp bậc bạn quan
                  tâm (chỉ tên mục trong danh mục, không lưu câu chữ bạn gửi, không ghi vào hồ sơ CV) để phân loại hồ sơ
                  và gợi ý nội dung phù hợp. Lưu tối đa {formatNumber(mcp.interestRetentionDays)} ngày kể từ lần tra cứu
                  gần nhất.{" "}
                  <Link href="/app/quyen-du-lieu#nhu-cau" className="font-medium text-primary">
                    Xem, xoá hoặc ngừng ghi nhận
                  </Link>
                  .
                </Bullet>
              ) : null}
              <Bullet icon={LockKeyIcon}>
                Giữ URL kết nối như mật khẩu. Ai có URL đều dùng được lượt của bạn - lỡ lộ thì bấm Tạo lại khoá. URL
                được lưu trong cài đặt của ứng dụng AI bạn dán vào.
              </Bullet>
              <Bullet icon={InformationCircleIcon}>
                CV, JD bạn dán vào Claude, ChatGPT, Gemini... do nhà cung cấp ứng dụng đó xử lý (thường ở nước ngoài)
                theo chính sách riêng của họ. Bạn có thể bỏ số điện thoại, email, địa chỉ khỏi CV trước khi dán - AI
                không cần các thông tin này để sửa CV.
              </Bullet>
            </ul>
            <div className="mt-4 flex flex-col gap-2 rounded-xl bg-primary/5 p-3">
              <Badge className="w-fit bg-primary/10 text-primary">
                <Icon icon={SparklesIcon} size={12} /> Nội dung được hỗ trợ bởi AI
              </Badge>
              <p className="text-xs text-muted-foreground">
                Câu trả lời trong ứng dụng AI của bạn là nội dung do AI tạo ra dựa trên tri thức tham khảo của chúng
                tôi, có thể chưa chính xác. Bạn tự kiểm tra CV trước khi nộp và chỉ ghi thông tin đúng sự thật về bạn.
              </p>
              <p className="text-xs text-muted-foreground">
                <Link href="/dieu-khoan" className="font-medium text-primary">
                  Điều khoản (mục 4a)
                </Link>
                {" · "}
                <Link href="/bao-mat" className="font-medium text-primary">
                  Chính sách bảo mật
                </Link>
                {" · "}
                <Link href="/chinh-sach-ai" className="font-medium text-primary">
                  Thông báo sử dụng AI
                </Link>
              </p>
            </div>
          </Panel>
        </div>
      </div>
    </ConnectProvider>
  );
}
