"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { saveSettings } from "@/server/admin/settings";
import { TextAreaField, TextField, useAction } from "../_components/client";
import { ToneBadge } from "../_components/ui";

type FieldDef = {
  key: string;
  label: string;
  type?: "text" | "number" | "bool" | "textarea" | "email" | "time";
  hint?: string;
};
type GroupDef = { id: string; title: string; description: string; fields: FieldDef[] };

const GROUPS: GroupDef[] = [
  {
    id: "site",
    title: "Website",
    description: "Tên, SEO và địa chỉ hiển thị trong email và chính sách.",
    fields: [
      { key: "name", label: "Tên dịch vụ" },
      { key: "tagline", label: "Khẩu hiệu", hint: "Hiển thị ở trang chủ và chân trang." },
      { key: "url", label: "Địa chỉ website", hint: "Dùng trong link email, VD https://cv.noti.vn" },
      { key: "seoTitle", label: "Tiêu đề SEO" },
      { key: "seoDescription", label: "Mô tả SEO", type: "textarea" },
      { key: "supportEmail", label: "Email hỗ trợ", type: "email" },
    ],
  },
  {
    id: "company",
    title: "Thông tin pháp nhân",
    description: "Thay cho các biến {{company.*}} trong Điều khoản, Chính sách bảo mật và chân email.",
    fields: [
      { key: "name", label: "Tên pháp nhân" },
      { key: "taxCode", label: "Mã số thuế" },
      { key: "address", label: "Địa chỉ trụ sở" },
      { key: "representative", label: "Người đại diện" },
      { key: "email", label: "Email liên hệ", type: "email" },
      { key: "phone", label: "Số điện thoại" },
      { key: "dpoName", label: "Đầu mối bảo vệ dữ liệu" },
      { key: "dpoEmail", label: "Email bảo vệ dữ liệu", type: "email" },
    ],
  },
  {
    id: "messaging",
    title: "Gửi tin",
    description: "Áp dụng cho tin marketing theo NĐ 91/2020. Tin giao dịch không bị giới hạn khung giờ.",
    fields: [
      { key: "windowStart", label: "Gửi từ", type: "time" },
      { key: "windowEnd", label: "Gửi đến", type: "time" },
      { key: "maxMarketingPerDay", label: "Tối đa tin marketing/người/ngày", type: "number" },
      { key: "maxMarketingPerWeek", label: "Tối đa tin marketing/người/tuần", type: "number" },
      { key: "ratePerMinute", label: "Tốc độ gửi (tin/phút)", type: "number" },
      { key: "marketingSubjectPrefix", label: "Nhãn tiêu đề email quảng cáo", hint: "VD [QC]" },
    ],
  },
  {
    id: "retention",
    title: "Lưu trữ dữ liệu",
    description: "Thời hạn lưu được công bố trong Chính sách bảo mật. Việc xoá chạy tự động mỗi đêm.",
    fields: [
      { key: "inactiveMonths", label: "Xoá tài khoản không hoạt động sau (tháng)", type: "number" },
      { key: "consentYears", label: "Giữ bằng chứng đồng ý (năm)", type: "number" },
      { key: "securityLogMonths", label: "Giữ IP trong nhật ký (tháng)", type: "number" },
      { key: "messageLogMonths", label: "Giữ nhật ký gửi tin (tháng)", type: "number" },
      { key: "backupDays", label: "Bản sao lưu hết hạn sau (ngày)", type: "number" },
    ],
  },
  {
    id: "ai",
    title: "AI",
    description: "Giới hạn và cơ chế ngắt tạm khi nhà cung cấp lỗi liên tiếp.",
    fields: [
      {
        key: "providerListPublic",
        label: "Danh sách nhà cung cấp công bố",
        hint: "Hiển thị trong Thông báo sử dụng AI.",
      },
      { key: "maxJdChars", label: "Độ dài JD tối đa (ký tự)", type: "number" },
      { key: "maxCvPerDay", label: "Số CV tối đa/ứng viên/ngày", type: "number" },
      { key: "circuitFailures", label: "Ngắt tạm sau N lỗi liên tiếp", type: "number" },
      { key: "circuitWindowMin", label: "Trong khoảng (phút)", type: "number" },
      { key: "circuitCooldownMin", label: "Thời gian ngắt (phút)", type: "number" },
      { key: "cacheDays", label: "Lưu đệm phân tích JD (ngày)", type: "number" },
      { key: "shareItemCounts", label: "Cho AI biết số lượng mục hồ sơ (không có nội dung)", type: "bool" },
    ],
  },
  {
    id: "data",
    title: "Dữ liệu & nhà cung cấp",
    description: "Hiển thị trong Chính sách bảo mật mục chia sẻ dữ liệu và nơi lưu trữ.",
    fields: [
      { key: "location", label: "Nơi lưu trữ dữ liệu" },
      { key: "hostingVendor", label: "Nhà cung cấp máy chủ" },
      { key: "smtpVendor", label: "Nhà cung cấp email" },
      { key: "billingSummary", label: "Thông tin phí dịch vụ" },
    ],
  },
  {
    id: "map",
    title: "Bản đồ",
    description:
      "Ảnh nền của bản đồ việc làm ở trang chủ. Dùng nhà cung cấp cho phép sử dụng thương mại và ghi nguồn đúng yêu cầu của họ.",
    fields: [
      {
        key: "tileUrl",
        label: "Ảnh nền (giao diện sáng)",
        hint: "Mẫu https có {z}/{x}/{y}; tuỳ chọn {s} và {r}. Địa chỉ này hiện ra ở trình duyệt người xem: chỉ dán khoá công khai đã giới hạn theo tên miền, không dán khoá bí mật.",
      },
      {
        key: "tileUrlDark",
        label: "Ảnh nền (giao diện tối)",
        hint: "Để trống = dùng ảnh nền sáng và tự làm tối bằng bộ lọc màu.",
      },
      {
        key: "attribution",
        label: "Dòng ghi nguồn",
        hint: "Bắt buộc. Các phần cách nhau bằng dấu · ; muốn có liên kết thì viết [© Tên](https://...).",
      },
      {
        key: "askBeforeLoad",
        label: "Hỏi trước khi tải bản đồ đường phố",
        hint: "Khi bật, trang chủ mở bản đồ Cả nước; bản đồ đường phố chỉ tải sau khi người xem bấm nút. Nên bật nếu ảnh nền tải thẳng từ nhà cung cấp ở nước ngoài.",
        type: "bool",
      },
      {
        key: "proxyTiles",
        label: "Tải ảnh nền qua máy chủ của bạn",
        hint: "Chỉ bật khi nhà cung cấp cho phép. Khi tắt, trình duyệt người xem kết nối thẳng tới nhà cung cấp - cần nêu tên họ trong Chính sách bảo mật.",
        type: "bool",
      },
      {
        key: "defaultProvince",
        label: "Tỉnh/thành mở sẵn",
        hint: "Slug trong Danh mục › Tỉnh/thành, VD ha-noi. Để trống = tỉnh đang có nhiều việc nhất.",
      },
    ],
  },
  {
    id: "jobs",
    title: "Tin tuyển dụng",
    description: "Tin do doanh nghiệp đăng. Duyệt tin tại mục Tin tuyển dụng.",
    fields: [
      { key: "postingEnabled", label: "Nhận tin tuyển dụng mới", type: "bool" },
      { key: "postingDays", label: "Số ngày hiển thị sau khi duyệt", type: "number", hint: "Từ 7 đến 180." },
      { key: "maxPendingPerUser", label: "Số tin chờ duyệt tối đa/tài khoản", type: "number", hint: "Từ 1 đến 50." },
      {
        key: "retentionDays",
        label: "Tự xoá tin cũ sau (ngày)",
        type: "number",
        hint: "Mỗi đêm hệ thống xoá hẳn tin đã đóng hoặc bị từ chối sau số ngày này kể từ lúc đóng hoặc từ chối, tin hết hạn hiển thị sau số ngày này kể từ hạn, tin chờ duyệt bị bỏ quên sau số ngày này kể từ lần gửi hoặc sửa cuối, kèm logo, hồ sơ ứng tuyển và công ty không còn tin (hồ sơ xác minh doanh nghiệp không còn tin cũng xoá sau số ngày này kể từ lần cập nhật cuối). Từ 1 đến 3650. Chính sách bảo mật mục 7 tự lấy đúng số này qua {{jobs.retentionDays}}.",
      },
      {
        key: "sampleWhenEmpty",
        label: "Hiện tin minh hoạ khi chưa có tin thật",
        hint: "Tin minh hoạ là tin tự sinh, có tên một số thương hiệu thật. Nên TẮT trước khi mở trang cho người dùng. Mục này tự tắt khi bạn duyệt tin thật đầu tiên.",
        type: "bool",
      },
      {
        key: "requireVerifiedEmployer",
        label: "Chỉ duyệt tin của doanh nghiệp đã xác minh",
        hint: "Bật: tin chỉ hiển thị khi doanh nghiệp đã được xác minh ở Admin › Xác minh doanh nghiệp. Tin đã hiển thị không bị ẩn khi bạn đổi mục này.",
        type: "bool",
      },
      {
        key: "applicationsEnabled",
        label: "Cho ứng viên ứng tuyển qua sharejob.vn",
        hint: 'Công tắc tổng: khi bật, tin đăng có ô "Nhận hồ sơ qua sharejob.vn" và ứng viên nộp CV ngay trên tin. Phải để TẮT cho tới khi doanh nghiệp có chỗ xem hồ sơ trên sharejob.vn (giai đoạn 2) và Điều khoản, Chính sách bảo mật đã nêu việc chia sẻ CV cho nhà tuyển dụng. Ứng viên đã nộp vẫn xem và rút được hồ sơ khi công tắc tắt.',
        type: "bool",
      },
      {
        key: "applicationMaxPerDay",
        label: "Số hồ sơ ứng viên được nộp mỗi ngày",
        type: "number",
        hint: "Từ 1 đến 200, tính theo ngày giờ Việt Nam. Chặn nộp tràn lan.",
      },
      {
        key: "applicationViewEnabled",
        label: "Cho doanh nghiệp xem hồ sơ ứng viên",
        hint: "Công tắc khẩn cấp: TẮT khi có sự cố rò rỉ hoặc cần rà soát hệ thống - doanh nghiệp tạm không mở được hồ sơ (hộp thư và tải CV đều bị từ chối). Ứng viên vẫn xem và rút hồ sơ của mình.",
        type: "bool",
      },
      {
        key: "applicationViewMaxPerDay",
        label: "Số bản CV doanh nghiệp được mở hoặc tải mỗi ngày",
        type: "number",
        hint: "Từ 10 đến 5000, mỗi tài khoản đăng tin, tính theo ngày giờ Việt Nam. Chặn tải hàng loạt; mỗi lần mở xem hoặc tải đều được ghi lại; ứng viên thấy lần mở đầu và số lần tải.",
      },
      {
        key: "applicationNotifyCandidate",
        label: "Email báo ứng viên khi trạng thái hồ sơ đổi",
        hint: "Gửi khi doanh nghiệp chuyển hồ sơ sang rút gọn, mời phỏng vấn, đề nghị, nhận việc hoặc chưa phù hợp. Nội dung sửa ở Mẫu tin (application_status).",
        type: "bool",
      },
      {
        key: "applicationNotifyEmployer",
        label: "Email báo doanh nghiệp khi có hồ sơ mới",
        hint: "Tối đa một email mỗi giờ cho mỗi tin, không kèm tên hay nội dung hồ sơ. Nội dung sửa ở Mẫu tin (application_received).",
        type: "bool",
      },
    ],
  },
  {
    id: "partner",
    title: "Phí và hoa hồng",
    description:
      "Số liệu trên trang Dành cho doanh nghiệp và Dành cho cộng tác viên. Đây là mức dự kiến để hiển thị, hệ thống chưa tính tiền.",
    fields: [
      { key: "showFees", label: "Hiện bảng phí và tỷ lệ hoa hồng", type: "bool" },
      { key: "proFeeMonthsMin", label: "Chuyên viên, quản lý: phí thấp nhất (tháng lương)", type: "number" },
      { key: "proFeeMonthsMax", label: "Chuyên viên, quản lý: phí cao nhất (tháng lương)", type: "number" },
      { key: "proFeeMinMillion", label: "Chuyên viên, quản lý: phí tối thiểu (triệu)", type: "number" },
      { key: "proGuaranteeDays", label: "Chuyên viên, quản lý: bảo hành (ngày, tối đa 60)", type: "number" },
      { key: "proPaymentNote", label: "Chuyên viên, quản lý: cách thanh toán" },
      { key: "activationFeeMinMillion", label: "Phí kích hoạt thấp nhất (triệu)", type: "number" },
      { key: "activationFeeMaxMillion", label: "Phí kích hoạt cao nhất (triệu)", type: "number" },
      { key: "earlyFeeMinMillion", label: "Thực tập, mới tốt nghiệp: phí thấp nhất (triệu/người)", type: "number" },
      { key: "earlyFeeMaxMillion", label: "Thực tập, mới tốt nghiệp: phí cao nhất (triệu/người)", type: "number" },
      { key: "earlyGuaranteeDays", label: "Thực tập, mới tốt nghiệp: bảo hành (ngày, tối đa 60)", type: "number" },
      { key: "workerFeeMinMillion", label: "KCN phổ thông: phí thấp nhất (triệu/người)", type: "number" },
      { key: "workerFeeMaxMillion", label: "KCN phổ thông: phí cao nhất (triệu/người)", type: "number" },
      { key: "workerMinHeads", label: "KCN phổ thông: đơn tối thiểu (người)", type: "number" },
      { key: "workerPaymentNote", label: "KCN phổ thông: cách thanh toán" },
      { key: "technicianFeeMonthsMin", label: "KCN kỹ thuật: phí thấp nhất (tháng lương)", type: "number" },
      { key: "technicianFeeMonthsMax", label: "KCN kỹ thuật: phí cao nhất (tháng lương)", type: "number" },
      { key: "technicianMinHeads", label: "KCN kỹ thuật: đơn tối thiểu (người)", type: "number" },
      { key: "technicianPaymentNote", label: "KCN kỹ thuật: cách thanh toán" },
      { key: "commissionBronze", label: "Hoa hồng hạng Đồng (%)", type: "number" },
      { key: "commissionSilver", label: "Hoa hồng hạng Bạc (%)", type: "number" },
      { key: "commissionGold", label: "Hoa hồng hạng Vàng (%)", type: "number" },
      { key: "commissionPlatinum", label: "Hoa hồng hạng Bạch kim (%)", type: "number" },
      { key: "commissionDiamond", label: "Hoa hồng hạng Kim cương (%)", type: "number" },
    ],
  },
  {
    id: "cvReview",
    title: "Chấm CV",
    description: "Chấm hồ sơ theo 6 tiêu chí bằng quy tắc chạy trên máy chủ, không gọi AI.",
    fields: [
      { key: "enabled", label: "Bật tính năng Chấm CV", type: "bool" },
      {
        key: "resultWords",
        label: "Từ cho thấy có kết quả",
        type: "textarea",
        hint: "Cách nhau bằng dấu phẩy.",
      },
      {
        key: "weakStarters",
        label: "Cụm mở đầu chung chung",
        type: "textarea",
        hint: "Cách nhau bằng dấu phẩy.",
      },
    ],
  },
  {
    id: "survey",
    title: "Khảo sát",
    description: "Khảo sát theo vai trò của người dùng. Câu hỏi sửa tại mục Khảo sát.",
    fields: [
      {
        key: "minGroupSize",
        label: "Số người trả lời tối thiểu để hiện số liệu",
        type: "number",
        hint: "Từ 3 đến 100. Nhóm ít người hơn số này bị ẩn khỏi thống kê. Chính sách bảo mật lấy đúng số này.",
      },
    ],
  },
  {
    id: "features",
    title: "Tính năng",
    description: "Bật tắt nhanh khi bảo trì.",
    fields: [
      { key: "allowSignup", label: "Cho phép đăng ký mới", type: "bool" },
      { key: "maintenanceMessage", label: "Thông điệp bảo trì", type: "textarea" },
    ],
  },
];

type Values = Record<string, Record<string, unknown>>;

export function SettingsForm({ initial, queue }: { initial: Values; queue: Record<string, unknown> }) {
  const [active, setActive] = React.useState(GROUPS[0].id);
  const group = GROUPS.find((g) => g.id === active)!;
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[220px_1fr]">
      <nav aria-label="Nhóm cài đặt" className="flex gap-1 overflow-x-auto lg:flex-col">
        {GROUPS.map((g) => (
          <button
            key={g.id}
            type="button"
            onClick={() => setActive(g.id)}
            aria-current={active === g.id ? "page" : undefined}
            className={cn(
              "rounded-4xl px-4 py-2 text-left text-sm font-medium whitespace-nowrap text-muted-foreground hover:bg-muted",
              active === g.id && "bg-card text-foreground shadow-sm ring-1 ring-border",
            )}
          >
            {g.title}
          </button>
        ))}
      </nav>
      <div className="flex flex-col gap-6">
        <GroupForm key={group.id} group={group} initial={initial[group.id] ?? {}} />
        {group.id === "features" ? (
          <section className="rounded-2xl border bg-card p-5 text-sm">
            <p className="font-semibold">Hàng đợi xử lý</p>
            <p className="mt-1 text-muted-foreground">
              Chế độ:{" "}
              <ToneBadge>
                {queue.mode === "redis"
                  ? "Redis + worker"
                  : queue.mode === "inline"
                    ? "Chạy trực tiếp (không có Redis)"
                    : "Không xác định"}
              </ToneBadge>
            </p>
            {queue.mode === "redis" ? (
              <p className="mt-2 font-mono text-xs text-muted-foreground">
                chờ {String(queue.waiting ?? 0)} · đang chạy {String(queue.active ?? 0)} · hẹn giờ{" "}
                {String(queue.delayed ?? 0)} · lỗi {String(queue.failed ?? 0)}
              </p>
            ) : null}
          </section>
        ) : null}
      </div>
    </div>
  );
}

function GroupForm({ group, initial }: { group: GroupDef; initial: Record<string, unknown> }) {
  const { pending, run } = useAction();
  const [values, setValues] = React.useState<Record<string, unknown>>(initial);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const dirty = JSON.stringify(values) !== JSON.stringify(initial);
  const set = (k: string, v: unknown) => setValues((s) => ({ ...s, [k]: v }));

  return (
    <form
      className="flex flex-col gap-5 rounded-2xl border bg-card p-5 md:p-6"
      onSubmit={async (e) => {
        e.preventDefault();
        const payload: Record<string, unknown> = {};
        for (const f of group.fields) {
          const v = values[f.key];
          payload[f.key] = f.type === "number" ? Number(v) : f.type === "bool" ? Boolean(v) : String(v ?? "");
        }
        const r = await run(() => saveSettings({ group: group.id, values: payload }));
        setErrors(r.ok ? {} : (r.fieldErrors ?? {}));
      }}
    >
      <div>
        <h2 className="font-semibold">{group.title}</h2>
        <p className="text-sm text-muted-foreground">{group.description}</p>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {group.fields.map((f) => {
          const id = `set-${group.id}-${f.key}`;
          if (f.type === "bool") {
            return (
              <div key={f.key} className="flex items-center justify-between gap-4 rounded-xl border p-3 md:col-span-2">
                <div className="flex min-w-0 flex-col gap-1">
                  <Label htmlFor={id}>{f.label}</Label>
                  {f.hint ? (
                    <p id={`${id}-hint`} className="text-sm text-muted-foreground">
                      {f.hint}
                    </p>
                  ) : null}
                </div>
                <Switch
                  id={id}
                  aria-describedby={f.hint ? `${id}-hint` : undefined}
                  checked={Boolean(values[f.key])}
                  onCheckedChange={(v) => set(f.key, Boolean(v))}
                />
              </div>
            );
          }
          if (f.type === "textarea") {
            return (
              <TextAreaField
                key={f.key}
                id={id}
                label={f.label}
                hint={f.hint}
                error={errors[f.key]}
                className="md:col-span-2"
                value={String(values[f.key] ?? "")}
                onChange={(e) => set(f.key, e.target.value)}
              />
            );
          }
          return (
            <TextField
              key={f.key}
              id={id}
              label={f.label}
              hint={f.hint}
              error={errors[f.key]}
              type={f.type ?? "text"}
              step={f.type === "number" ? "any" : undefined}
              value={String(values[f.key] ?? "")}
              onChange={(e) => set(f.key, e.target.value)}
            />
          );
        })}
      </div>
      <div className="flex gap-2">
        <Button type="submit" variant="brand" size="lg" disabled={pending || !dirty}>
          Lưu {group.title.toLowerCase()}
        </Button>
        {dirty ? (
          <Button type="button" variant="ghost" size="lg" onClick={() => setValues(initial)}>
            Hoàn tác
          </Button>
        ) : null}
      </div>
    </form>
  );
}
