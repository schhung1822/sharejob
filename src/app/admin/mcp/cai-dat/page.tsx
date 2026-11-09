import Link from "next/link";
import { requireAdmin } from "@/server/auth/session";
import { can } from "@/server/auth/rbac";
import { getSetting } from "@/server/settings";
import { mcpEndpointUrl } from "@/server/mcp/url";
import { otpTemplateStatus } from "@/server/mcp/admin-queries";
import { DEFAULT_MCP_PROMPTS, MCP_TOOL_NAMES, MCP_TOOLS } from "@/server/mcp/catalog";
import { PageHeader, Panel, StatusDot } from "@/components/page";
import { GeneralForm, SettingsGroupForm, ToolsForm } from "./settings-forms";
import { PromptsEditor } from "./prompts-editor";
import { SettingsTabs } from "./unsaved";

export const metadata = { title: "Cài đặt MCP" };
export const dynamic = "force-dynamic";

const TABS = [
  { id: "chung", label: "Chung" },
  { id: "han-muc", label: "Khoá & hạn mức" },
  { id: "xac-minh", label: "Xác minh" },
  { id: "cong-cu", label: "Công cụ" },
  { id: "prompt", label: "Prompt soạn sẵn" },
  { id: "nhu-cau", label: "Khu vực & nhu cầu" },
  { id: "tri-thuc", label: "Kho tri thức" },
] as const;
type TabId = (typeof TABS)[number]["id"];

export default async function McpSettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const viewer = await requireAdmin("mcp.manage");
  const sp = await searchParams;
  const tab: TabId = TABS.some((t) => t.id === sp.tab) ? (sp.tab as TabId) : "chung";
  const [mcp, verification, knowledge] = await Promise.all([
    getSetting("mcp"),
    getSetting("verification"),
    getSetting("knowledge"),
  ]);

  let body: React.ReactNode = null;
  if (tab === "chung") {
    // Chỉ hiển thị cho admin: được phép dùng host của request khi site.url chưa cấu hình
    const endpoint = await mcpEndpointUrl({ allowRequestHost: true });
    body = (
      <GeneralForm
        initial={{ enabled: mcp.enabled, serverName: mcp.serverName, instructions: mcp.instructions }}
        endpoint={endpoint}
        fromEnv={Boolean(process.env.APP_URL?.trim())}
      />
    );
  } else if (tab === "han-muc") {
    body = (
      <SettingsGroupForm
        kind="mcp"
        title="Khoá & hạn mức"
        description="Áp dụng cho mọi khoá, trừ khoá có hạn mức riêng (sửa ở trang chi tiết khoá)."
        submitLabel="Lưu hạn mức"
        initial={{
          maxKeysPerUser: mcp.maxKeysPerUser,
          keyExpiryDays: mcp.keyExpiryDays,
          dailyLimit: mcp.dailyLimit,
          perMinuteLimit: mcp.perMinuteLimit,
          allowHeaderAuth: mcp.allowHeaderAuth,
          maxIpsPerDay: mcp.maxIpsPerDay,
          autoSuspendOnAbuse: mcp.autoSuspendOnAbuse,
          logRetentionDays: mcp.logRetentionDays,
          linkBackToSite: mcp.linkBackToSite,
        }}
        fields={[
          { key: "maxKeysPerUser", label: "Số khoá tối đa mỗi ứng viên", type: "number", hint: "Từ 1 đến 10." },
          {
            key: "keyExpiryDays",
            label: "Khoá hết hạn sau (ngày)",
            type: "number",
            hint: "0 = không hết hạn. Áp dụng cho khoá tạo mới.",
          },
          {
            key: "dailyLimit",
            label: "Lượt gọi công cụ/ngày mỗi khoá",
            type: "number",
            hint: "Tính từ 0 giờ, giờ Việt Nam.",
          },
          { key: "perMinuteLimit", label: "Lượt gọi/phút mỗi khoá", type: "number" },
          {
            key: "maxIpsPerDay",
            label: "Ngưỡng IP khác nhau/24 giờ",
            type: "number",
            hint: "Vượt ngưỡng = nghi chia sẻ khoá, cảnh báo trên trang Khoá MCP.",
          },
          {
            key: "logRetentionDays",
            label: "Giữ nhật ký MCP (ngày)",
            type: "number",
            hint: "Từ 1 đến 90 ngày. Nhật ký chi tiết có thể là dữ liệu nhạy cảm - nên giữ ngắn.",
          },
          {
            key: "autoSuspendOnAbuse",
            label: "Tự tạm khoá khi vượt ngưỡng IP",
            type: "bool",
            hint: "Tắt = chỉ cảnh báo, bạn tự quyết định tạm khoá.",
          },
          {
            key: "allowHeaderAuth",
            label: "Cho phép gửi khoá qua header Authorization: Bearer",
            type: "bool",
            hint: "Một số ứng dụng AI không hỗ trợ khoá trong URL.",
          },
          {
            key: "linkBackToSite",
            label: "Chèn link về website trong kết quả công cụ",
            type: "bool",
            hint: "VD link xem mẫu CV, link tạo CV.",
          },
        ]}
      />
    );
  } else if (tab === "xac-minh") {
    const tpl = await otpTemplateStatus();
    const canTemplates = can(viewer.admin.role, "messaging.config");
    body = (
      <>
        <SettingsGroupForm
          kind="verification"
          title="Xác minh trước khi tạo khoá"
          description="Mã OTP gửi qua email (mẫu email_otp) và Zalo ZNS (mẫu phone_otp). Mã không được lưu dạng gốc."
          submitLabel="Lưu xác minh"
          initial={{
            requireEmailVerified: mcp.requireEmailVerified,
            requirePhoneVerified: mcp.requirePhoneVerified,
            trustSignInEmail: verification.trustSignInEmail,
            otpLength: verification.otpLength,
            otpTtlMinutes: verification.otpTtlMinutes,
            maxAttempts: verification.maxAttempts,
            resendCooldownSec: verification.resendCooldownSec,
            maxSendsPerDay: verification.maxSendsPerDay,
          }}
          fields={[
            { key: "requireEmailVerified", label: "Bắt buộc xác minh email", type: "bool" },
            {
              key: "requirePhoneVerified",
              label: "Bắt buộc xác minh số điện thoại (OTP qua ZNS)",
              type: "bool",
            },
            {
              key: "trustSignInEmail",
              label: "Coi email đăng nhập Google / link một lần là đã xác minh",
              type: "bool",
            },
            { key: "otpLength", label: "Độ dài mã OTP", type: "number", hint: "Từ 6 đến 8 chữ số." },
            { key: "otpTtlMinutes", label: "Mã hết hạn sau (phút)", type: "number", hint: "Từ 1 đến 30." },
            { key: "maxAttempts", label: "Số lần nhập sai tối đa", type: "number", hint: "Từ 1 đến 5." },
            { key: "resendCooldownSec", label: "Chờ gửi lại (giây)", type: "number", hint: "Từ 10 đến 600." },
            {
              key: "maxSendsPerDay",
              label: "Số lần gửi mã/ngày",
              type: "number",
              hint: "Theo ứng viên và theo số điện thoại. Từ 1 đến 10.",
            },
          ]}
        />
        <Panel title="Mẫu tin gửi mã" description="Sửa nội dung, chọn template Zalo và map tham số trong Mẫu tin.">
          <ul className="flex flex-col divide-y">
            <TemplateRow
              name="Email · email_otp"
              ok={tpl.email.ready}
              status={tpl.email.ready ? "Đang bật" : tpl.email.exists ? "Đang tắt" : "Chưa có mẫu"}
              href={canTemplates ? (tpl.email.id ? `/admin/mau-tin/${tpl.email.id}` : "/admin/mau-tin") : null}
            />
            <TemplateRow
              name="Zalo ZNS · phone_otp"
              ok={tpl.phone.ready}
              status={
                tpl.phone.ready
                  ? "Đã chọn template Zalo"
                  : !tpl.phone.exists
                    ? "Chưa có mẫu"
                    : !tpl.phone.hasZaloTemplate
                      ? "Chưa chọn template Zalo"
                      : "Đang tắt"
              }
              href={canTemplates ? (tpl.phone.id ? `/admin/mau-tin/${tpl.phone.id}` : "/admin/mau-tin") : null}
            />
          </ul>
          {!canTemplates ? (
            <p className="mt-3 text-xs text-muted-foreground">Bạn cần quyền cấu hình gửi tin để sửa mẫu tin.</p>
          ) : null}
        </Panel>
      </>
    );
  } else if (tab === "cong-cu") {
    body = (
      <ToolsForm
        tools={MCP_TOOL_NAMES.map((name) => ({
          name,
          title: MCP_TOOLS[name].title,
          defaultDescription: MCP_TOOLS[name].description,
          enabled: mcp.tools[name]?.enabled ?? true,
          description: mcp.tools[name]?.description ?? "",
        }))}
      />
    );
  } else if (tab === "nhu-cau") {
    body = (
      <SettingsGroupForm
        kind="mcp"
        title="Khu vực làm việc & nhu cầu tìm việc"
        description="Nhắc ứng dụng AI hỏi khu vực khi lấy tiêu chí, và ghi nhận ngành, vị trí, công ty, khu vực, cấp bậc ứng viên tra cứu để phân loại trong Admin › Ứng viên."
        submitLabel="Lưu cài đặt"
        initial={{
          askLocation: mcp.askLocation,
          trackJobInterest: mcp.trackJobInterest,
          jobSeekingDays: mcp.jobSeekingDays,
          interestRetentionDays: mcp.interestRetentionDays,
        }}
        fields={[
          {
            key: "askLocation",
            label: "Nhắc AI hỏi khu vực làm việc",
            type: "bool",
            hint: "Khi lấy tiêu chí tuyển dụng / bố cục CV mà chưa có khu vực, kết quả có dòng nhắc AI hỏi người dùng muốn làm việc ở tỉnh/thành nào hoặc làm từ xa.",
          },
          {
            key: "trackJobInterest",
            label: "Ghi nhận nhu cầu tìm việc",
            type: "bool",
            hint: "Chỉ bật sau khi Chính sách bảo mật 1.2.0 đã có hiệu lực (hệ thống tự bỏ qua nếu chưa). Chỉ lưu thực thể trong danh mục (ngành, vị trí, công ty, khu vực, cấp bậc), không lưu câu chữ ứng viên gửi, không ghi vào hồ sơ CV.",
          },
          {
            key: "jobSeekingDays",
            label: "Coi là đang tìm việc trong (ngày)",
            type: "number",
            hint: "Từ 1 đến 365. Không tra cứu qua Kết nối AI quá số ngày này thì bỏ nhãn Đang tìm việc.",
          },
          {
            key: "interestRetentionDays",
            label: "Giữ nhu cầu tìm việc (ngày)",
            type: "number",
            hint: "Từ 30 đến 730. Mục không được tra cứu lại quá số ngày này bị xoá tự động (bảo trì hằng ngày). Hiển thị trong Chính sách bảo mật.",
          },
        ]}
      />
    );
  } else if (tab === "prompt") {
    body = (
      <PromptsEditor
        initial={mcp.prompts.length ? mcp.prompts : DEFAULT_MCP_PROMPTS}
        usingDefaults={!mcp.prompts.length}
        defaults={DEFAULT_MCP_PROMPTS}
      />
    );
  } else {
    body = (
      <SettingsGroupForm
        kind="knowledge"
        title="Kho tri thức"
        description="Nhập liệu bằng AI và cách công cụ MCP trả thông tin công ty."
        submitLabel="Lưu kho tri thức"
        initial={{
          maxRawChars: knowledge.maxRawChars,
          rawRetentionDays: knowledge.rawRetentionDays,
          autoPublish: knowledge.autoPublish,
          showSources: knowledge.showSources,
        }}
        fields={[
          {
            key: "maxRawChars",
            label: "Độ dài nguồn thô tối đa (ký tự)",
            type: "number",
            hint: "Từ 1.000 đến 200.000. Nguồn dài hơn bị cắt trước khi gửi AI.",
          },
          {
            key: "rawRetentionDays",
            label: "Giữ văn bản nguồn thô (ngày)",
            type: "number",
            hint: "Từ 7 đến 365 ngày sau khi xử lý. Quá hạn: xoá văn bản nguồn, tên file, ghi chú AI và bản nháp chưa duyệt/bị từ chối.",
          },
          {
            key: "autoPublish",
            label: "Tự xuất bản bản nháp AI tạo (không cần duyệt)",
            type: "bool",
            warn: "Không khuyến nghị: AI có thể hiểu sai nguồn. Bản nháp sẽ đến tay ứng viên qua MCP mà không ai kiểm tra.",
          },
          { key: "showSources", label: "Hiện nguồn tham khảo của công ty qua MCP", type: "bool" },
        ]}
      />
    );
  }

  return (
    <>
      <PageHeader
        title="Cài đặt MCP"
        description="Kết nối AI qua MCP, xác minh ứng viên, công cụ, prompt soạn sẵn và kho tri thức. Mọi thay đổi được ghi nhật ký."
      />
      <SettingsTabs tabs={TABS} active={tab} enabled={mcp.enabled} />
      {body}
    </>
  );
}

function TemplateRow({ name, ok, status, href }: { name: string; ok: boolean; status: string; href: string | null }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm first:pt-0 last:pb-0">
      <span className="flex items-center gap-2 font-medium">
        <StatusDot tone={ok ? "success" : "warning"} />
        {name}
      </span>
      <span className="flex items-center gap-3">
        <span className={ok ? "text-muted-foreground" : "text-warning-foreground"}>{status}</span>
        {href ? (
          <Link href={href} className="font-semibold text-primary underline-offset-4 hover:underline">
            Sửa mẫu
          </Link>
        ) : null}
      </span>
    </li>
  );
}
