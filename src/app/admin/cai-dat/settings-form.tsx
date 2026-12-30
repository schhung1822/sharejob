"use client";

import * as React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { IDENTITY_MIN_DOC_VERSION } from "@/lib/identity-id";
import { PHONE_VERIFY_MIN_DOC_VERSION } from "@/lib/phone-verify";
import { TALENT_POOL_MIN_PRIVACY_VERSION, TALENT_POOL_MIN_TERMS_VERSION } from "@/lib/talent-pool";
import {
  CV_IMPORT_MAX_IMAGE_BYTES,
  CV_IMPORT_MAX_IMAGES,
  CV_IMPORT_MIN_PRIVACY_VERSION,
  CV_IMPORT_MIN_TERMS_VERSION,
} from "@/lib/cv-import";
import { CV_UPLOAD_MAX_BYTES } from "@/lib/job-application";
import { cn } from "@/lib/utils";
import { saveSettings } from "@/server/admin/settings";
import type { EditableSettingGroup } from "@/lib/settings-groups";
import { TextAreaField, TextField, useAction } from "../_components/client";
import { ToneBadge } from "../_components/ui";

type FieldDef = {
  key: string;
  label: string;
  type?: "text" | "number" | "bool" | "textarea" | "email" | "time";
  hint?: string;
};
type GroupDef = {
  id: EditableSettingGroup;
  title: string;
  description: string;
  fields: FieldDef[];
  /** Chữ của nút lưu khi tên nhóm viết thường đọc không xuôi (mặc định: "Lưu " + tên nhóm viết thường) */
  saveLabel?: string;
};

/**
 * Tình trạng mã theo dõi (GA4, GTM, Meta Pixel, TikTok Pixel) để hiện ở mục "Mã theo dõi".
 * Mã và token được sửa ở trang Theo dõi & chuyển đổi (token cần mã 2FA nên không nằm trong form Cài đặt).
 */
export type TrackingSummary = Array<{ name: string; state: "running" | "invalid" | "off"; id: string | null }>;

const TRACKING_TAB = "tracking";

/** Điều kiện để bước xác minh số điện thoại mở thật với người dùng (tính ở máy chủ, xem trang Cài đặt). */
export type PhoneChecks = {
  /** Có quyền công bố chính sách (legal.manage); không có thì chỉ nhắc nhờ Chủ sở hữu */
  canOpenLegal: boolean;
  /** problem = lý do tiếng Việt khi chưa gửi được mã, null = dùng được */
  template: { id: string | null; problem: string | null };
  /** Phiên bản Chính sách bảo mật đang công bố (null = chưa công bố bản nào) và đã đủ mới chưa */
  privacyVersion: string | null;
  privacyOk: boolean;
  /** Tên pháp nhân đã điền thật (câu đồng ý nêu tên này, mã băm của câu được lưu làm bằng chứng) */
  companyOk: boolean;
  /** Kết quả của cổng thật ở máy chủ (công tắc + chính sách + mẫu ZNS), để huy hiệu không nói khác thực tế */
  open: boolean;
  /** Môi trường thử nghiệm: thiếu mẫu ZNS hay tên pháp nhân nhưng cổng vẫn mở (mã in ra console máy chủ) */
  devFallback: boolean;
};

/** Điều kiện để hai bước nhập số CCCD (hộ kinh doanh, cộng tác viên) mở thật với người dùng (tính ở máy chủ). */
export type IdentityChecks = {
  /** Có quyền công bố chính sách (legal.manage); không có thì chỉ nhắc nhờ Chủ sở hữu */
  canOpenLegal: boolean;
  privacyVersion: string | null;
  privacyOk: boolean;
  termsVersion: string | null;
  termsOk: boolean;
  companyOk: boolean;
  /** Môi trường thử nghiệm: chưa điền tên pháp nhân nhưng cổng vẫn mở (dùng tên bản thử) */
  devFallback: boolean;
  /** Kết quả của cổng thật ở máy chủ (công tắc + văn bản + tên pháp nhân) */
  householdOpen: boolean;
  collaboratorOpen: boolean;
};

const GROUPS: GroupDef[] = [
  {
    id: "site",
    title: "Website",
    description: "Tên, SEO và địa chỉ hiển thị trong email và chính sách.",
    fields: [
      { key: "name", label: "Tên dịch vụ" },
      { key: "tagline", label: "Khẩu hiệu", hint: "Hiển thị ở trang chủ và chân trang." },
      { key: "url", label: "Địa chỉ website", hint: "Dùng trong link email, VD https://sharejob.vn" },
      { key: "seoTitle", label: "Tiêu đề SEO" },
      { key: "seoDescription", label: "Mô tả SEO", type: "textarea" },
      { key: "supportEmail", label: "Email hỗ trợ", type: "email" },
      {
        key: "hotline",
        label: "Hotline hỗ trợ",
        hint: "Hiện trong trung tâm thông báo. Để trống thì dùng số của pháp nhân.",
      },
      {
        key: "supportZaloUrl",
        label: "Link Zalo hỗ trợ",
        hint: "Địa chỉ https, ví dụ https://zalo.me/... Để trống thì dùng link Zalo ở dưới.",
      },
      {
        key: "facebookUrl",
        label: "Link Facebook",
        hint: "Địa chỉ https. Để trống thì icon ở chân trang không bấm được.",
      },
      { key: "youtubeUrl", label: "Link YouTube" },
      { key: "tiktokUrl", label: "Link TikTok" },
      { key: "threadsUrl", label: "Link Threads" },
      { key: "zaloUrl", label: "Link Zalo OA" },
      { key: "linkedinUrl", label: "Link LinkedIn" },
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
        key: "showInNav",
        label: "Hiện mục Bản đồ việc làm trên menu",
        hint: "Tắt = mục này ẩn khỏi menu đầu trang và chân trang (trang bản đồ vẫn mở được bằng đường dẫn). Bật khi đã có nhiều việc.",
        type: "bool",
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
      {
        key: "aiDraftEnabled",
        label: "Cho người đăng nhờ AI viết nháp nội dung tin",
        type: "bool",
        hint: "Chỉ thông tin về công việc đi tới AI. Cần ít nhất một nhà cung cấp AI đang bật. Prompt sửa ở Admin › AI › Prompt.",
      },
      {
        key: "aiDraftLinkEnabled",
        label: "Cho dán link website hoặc tin cũ để AI đọc và viết nháp",
        type: "bool",
        hint: "Máy chủ tải trang người đăng dán, rút phần chữ công khai, bỏ các dòng có liên hệ hoặc số giấy tờ rồi đưa cho AI. Mặc định tắt: chỉ bật sau khi luật sư rà Điều khoản và Chính sách bảo mật 2.2.0 và đã công bố, nhà cung cấp AI đã có hợp đồng xử lý dữ liệu. Mỗi lần đọc trang tính một lượt viết nháp.",
      },
      { key: "aiDraftMaxPerDay", label: "Số lượt viết nháp mỗi ngày cho một tài khoản", type: "number" },
      {
        key: "descriptionMinChars",
        label: "Mô tả công việc: số ký tự tối thiểu",
        type: "number",
        hint: "Tin có mô tả ngắn hơn số này không gửi duyệt được (áp dụng cả khi quản trị viên đăng hộ). 0 = không bắt buộc. Từ 0 đến 1000.",
      },
      {
        key: "postingRejectReasons",
        label: "Lý do soạn sẵn khi từ chối hoặc gỡ tin",
        type: "textarea",
        hint: "Mỗi dòng một lý do, tối đa 12 lý do, mỗi lý do từ 5 đến 300 ký tự. Câu đầu (tới dấu chấm) làm tên nút ở hộp duyệt tin, cả dòng được điền vào ô lý do và gửi cho người đăng.",
      },
      {
        key: "companyPageEnabled",
        label: "Cho doanh nghiệp soạn trang giới thiệu công ty",
        type: "bool",
        hint: "Duyệt trang ở mục Trang công ty. Gửi duyệt chỉ mở khi đã công bố Điều khoản từ 2.7.0 và Chính sách bảo mật từ 2.8.0. Tắt thì không soạn mới, trang đã duyệt vẫn hiện.",
      },
      {
        key: "companyPageAboutMinChars",
        label: "Trang công ty: phần giới thiệu tối thiểu (ký tự)",
        type: "number",
        hint: "0 = chỉ cần không để trống. Từ 0 đến 1000.",
      },
      {
        key: "companyPageMaxPhotos",
        label: "Trang công ty: số ảnh tối đa",
        type: "number",
        hint: "Không tính logo và ảnh bìa. Từ 1 đến 20.",
      },
      { key: "postingEnabled", label: "Nhận tin tuyển dụng mới", type: "bool" },
      { key: "postingDays", label: "Số ngày hiển thị sau khi duyệt", type: "number", hint: "Từ 7 đến 180." },
      {
        key: "extendWindowDays",
        label: "Gia hạn tin: hiện nút khi còn tối đa (ngày)",
        type: "number",
        hint: "Người đăng gia hạn tin đã duyệt (nội dung không đổi) thêm đúng số ngày hiển thị ở trên, không cần duyệt lại. Nút chỉ hiện khi tin còn không quá số ngày này tới hạn. Từ 1 đến 30.",
      },
      {
        key: "extendGraceDays",
        label: "Gia hạn tin: cho phép sau khi hết hạn (ngày)",
        type: "number",
        hint: "Tin hết hạn không quá số ngày này vẫn gia hạn được; quá thì người đăng nhân bản tin để gửi duyệt lại. 0 = không gia hạn tin đã hết hạn. Từ 0 đến 90.",
      },
      {
        key: "expiryNoticeDays",
        label: "Email nhắc tin sắp hết hạn (ngày trước)",
        type: "number",
        hint: "Gửi 1 email cho người đăng khi tin còn đúng chừng này ngày. 0 = không gửi. Nên không lớn hơn số ngày hiện nút gia hạn. Nội dung sửa ở Mẫu tin (job_expiring). Từ 0 đến 14.",
      },
      {
        key: "savedJobsMax",
        label: "Số việc ứng viên lưu được tối đa",
        type: "number",
        hint: "Mỗi tài khoản lưu tối đa chừng này việc (nút Lưu việc). Đủ số này thì phải bỏ lưu bớt mới lưu thêm. Từ 1 đến 500.",
      },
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
        key: "applicationMaxPerDay",
        label: "Số hồ sơ ứng viên được nộp mỗi ngày",
        type: "number",
        hint: "Từ 1 đến 200, tính theo ngày giờ Việt Nam. Chặn nộp tràn lan.",
      },
      {
        key: "cvUploadEnabled",
        label: "Cho ứng viên nộp hồ sơ bằng tệp PDF có sẵn",
        hint: "Chỉ có hiệu lực khi Điều khoản dịch vụ và Chính sách bảo mật đã công bố từ bản 1.7.0. Tệp PDF tối đa 5 MB; từ chối tệp có mã lệnh, tệp đính kèm, ảnh quét, hoặc khi phát hiện số CCCD, hộ chiếu trong phần chữ đọc được. Hệ thống không quét virus. Công bố bản 1.7.0 là mục này có hiệu lực ngay.",
        type: "bool",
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
      {
        key: "rejectReasons",
        label: "Lý do từ chối hồ sơ",
        hint: "Mỗi dòng một lý do, tối đa 30 lý do, mỗi lý do tối đa 100 ký tự (dòng dài hơn bị bỏ qua); để trống thì không hỏi lý do. Doanh nghiệp phải chọn một lý do khi chuyển hồ sơ sang Chưa phù hợp và ứng viên đọc được. Chỉ nêu lý do công việc, không nêu giới tính, tuổi, ngoại hình, sức khoẻ, hôn nhân, quê quán. Chỉ dùng khi Điều khoản và Chính sách bảo mật đã công bố từ bản 1.7.0.",
        type: "textarea",
      },
      {
        key: "screeningMaxQuestions",
        label: "Số câu hỏi sàng lọc tối đa mỗi tin",
        type: "number",
        hint: "Từ 0 đến 5 (0 = tắt). Ứng viên phải trả lời khi nộp hồ sơ. Chỉ dùng khi Điều khoản và Chính sách bảo mật đã công bố từ bản 1.7.0.",
      },
      {
        key: "employerReminderHours",
        label: "Nhắc doanh nghiệp khi hồ sơ chưa được trả lời (giờ)",
        type: "number",
        hint: "Từ 0 đến 240 (0 = không nhắc). Mỗi hồ sơ nhắc một lần, gửi ở bước bảo trì hằng ngày nên có thể trễ thêm tới một ngày. Nội dung sửa ở Mẫu tin (application_pending). Cũng là thời gian chờ trước khi một hồ sơ được tính vào tỉ lệ phản hồi.",
      },
      {
        key: "staffEscalateHours",
        label: "Báo nhân viên nhắc doanh nghiệp khi hồ sơ chờ quá lâu (giờ)",
        type: "number",
        hint: "Từ 0 đến 480 (0 = tắt). Tin xuất hiện ở Tin tuyển dụng › Hồ sơ chờ quá lâu, và mỗi ngày một email gộp gửi tới email hỗ trợ (Cài đặt › Website). Chạy khi Chính sách bảo mật đã công bố từ bản 2.7.0. Nội dung sửa ở Mẫu tin (application_overdue).",
      },
      {
        key: "responseBadgeEnabled",
        label: "Hiện thời gian và tỉ lệ phản hồi của nhà tuyển dụng",
        hint: 'Mặc định tắt. Bật thì: trang tin có nhãn "Thường phản hồi trong X ngày" và câu giải thích ở mục Cách ứng tuyển; danh sách việc của cộng tác viên ghi nhãn kèm tỉ lệ làm tròn và số hồ sơ theo bậc (tỉ lệ thấp cũng hiện ở đây); trang Việc đã ứng tuyển ghi một câu cho hồ sơ còn chờ. Nhãn chỉ có khi ít nhất hai phần ba số hồ sơ trong 90 ngày đã được phản hồi. Không hiện với hộ kinh doanh, tin sharejob.vn nhận hồ sơ thay và doanh nghiệp đã được ẩn ở Xác minh doanh nghiệp. Cần Điều khoản từ bản 2.9.0 và Chính sách bảo mật từ bản 2.11.0 đã công bố. Trước khi bật, nên báo người đăng tin trước ít nhất 7 ngày (Điều khoản mục 10).',
        type: "bool",
      },
      {
        key: "responseBadgeMinApplications",
        label: "Số hồ sơ tối thiểu để hiện thời gian và tỉ lệ phản hồi",
        type: "number",
        hint: 'Từ 5 đến 100. Đếm hồ sơ của nhà tuyển dụng trong 90 ngày gần nhất, đã nộp quá số giờ ở ô "Nhắc doanh nghiệp khi hồ sơ chưa được trả lời" (0 thì tính 48 giờ). Ít hơn thì không hiện gì.',
      },
      {
        key: "warnSeniorMinSalary",
        label: "Cảnh báo: cấp cao mà lương trần dưới (triệu/tháng)",
        type: "number",
        hint: "Áp dụng cho Senior, Trưởng nhóm, Quản lý. Người đăng và người duyệt thấy cảnh báo; không chặn tin.",
      },
      {
        key: "warnInternMaxSalary",
        label: "Cảnh báo: thực tập sinh mà lương sàn trên (triệu/tháng)",
        type: "number",
      },
      {
        key: "warnEntryMaxExperience",
        label: "Cảnh báo: thực tập, mới tốt nghiệp mà yêu cầu trên (năm kinh nghiệm)",
        type: "number",
      },
      {
        key: "warnSeniorMinExperience",
        label: "Cảnh báo: cấp cao mà yêu cầu dưới (năm kinh nghiệm)",
        type: "number",
        hint: "Đặt 0 để tắt cảnh báo này.",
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
      {
        key: "trialUrl",
        label: 'Nút "Đăng ký dùng thử tuyển hộ": link Zalo',
        hint: "Đường dẫn bắt đầu bằng https://, VD https://zalo.me/... Để trống = nút mở email gửi tới email công ty với nội dung điền sẵn. Trang web không lưu thông tin người bấm.",
      },
      { key: "proFeeMonthsMin", label: "Chuyên viên, quản lý: phí thấp nhất (tháng lương)", type: "number" },
      { key: "proFeeMonthsMax", label: "Chuyên viên, quản lý: phí cao nhất (tháng lương)", type: "number" },
      { key: "proFeeMinMillion", label: "Chuyên viên, quản lý: phí tối thiểu (triệu)", type: "number" },
      { key: "proGuaranteeDays", label: "Chuyên viên, quản lý: bảo hành (ngày, tối đa 60)", type: "number" },
      {
        key: "proInstallment1Pct",
        label: "Chuyên viên, quản lý: đợt 1 (% phí, thu khi đi làm)",
        type: "number",
        hint: "Đợt 2 thu ở giữa thời gian bảo hành, đợt 3 thu khi hết bảo hành và tự tính bằng 100% trừ hai đợt đầu. Không có mốc nào sau ngày thứ 60.",
      },
      { key: "proInstallment2Pct", label: "Chuyên viên, quản lý: đợt 2 (% phí)", type: "number" },
      {
        key: "commissionFirstPayoutPct",
        label: "Chuyên viên, mới tốt nghiệp: hoa hồng chi đợt 1 (% hoa hồng)",
        type: "number",
        hint: "Chi sau khi doanh nghiệp trả đợt phí đầu. Phần còn lại chi khi hết bảo hành và doanh nghiệp đã trả đủ. Hai trang công khai dùng chung các số mốc này nên luôn khớp nhau.",
      },
      { key: "activationFeeMinMillion", label: "Phí kích hoạt thấp nhất (triệu)", type: "number" },
      { key: "activationFeeMaxMillion", label: "Phí kích hoạt cao nhất (triệu)", type: "number" },
      { key: "earlyFeeMinMillion", label: "Thực tập, mới tốt nghiệp: phí thấp nhất (triệu/người)", type: "number" },
      { key: "earlyFeeMaxMillion", label: "Thực tập, mới tốt nghiệp: phí cao nhất (triệu/người)", type: "number" },
      { key: "earlyGuaranteeDays", label: "Thực tập, mới tốt nghiệp: bảo hành (ngày, tối đa 60)", type: "number" },
      {
        key: "earlyInstallment1Pct",
        label: "Mới tốt nghiệp: đợt 1 (% phí, thu khi đi làm)",
        type: "number",
        hint: "Phần còn lại thu khi hết bảo hành. Thực tập sinh không có bảo hành nên trả một lần khi đi làm.",
      },
      { key: "workerFeeMinMillion", label: "KCN phổ thông: phí thấp nhất (triệu/người)", type: "number" },
      { key: "workerFeeMaxMillion", label: "KCN phổ thông: phí cao nhất (triệu/người)", type: "number" },
      { key: "workerMinHeads", label: "KCN phổ thông: đơn tối thiểu (người)", type: "number" },
      {
        key: "workerInstallment1Pct",
        label: "KCN phổ thông: mốc 30 ngày công (% phí)",
        type: "number",
        hint: "Phần còn lại thu ở mốc 60 ngày công.",
      },
      { key: "technicianFeeMonthsMin", label: "KCN kỹ thuật: phí thấp nhất (tháng lương)", type: "number" },
      { key: "technicianFeeMonthsMax", label: "KCN kỹ thuật: phí cao nhất (tháng lương)", type: "number" },
      { key: "technicianMinHeads", label: "KCN kỹ thuật: đơn tối thiểu (người)", type: "number" },
      {
        key: "technicianInstallment1Pct",
        label: "KCN kỹ thuật: thu khi đi làm (% phí)",
        type: "number",
        hint: "Phần còn lại thu vào ngày thứ 60.",
      },
      { key: "commissionBronze", label: "Hoa hồng hạng Đồng (%)", type: "number" },
      { key: "commissionSilver", label: "Hoa hồng hạng Bạc (%)", type: "number" },
      { key: "commissionGold", label: "Hoa hồng hạng Vàng (%)", type: "number" },
      { key: "commissionPlatinum", label: "Hoa hồng hạng Bạch kim (%)", type: "number" },
      { key: "commissionDiamond", label: "Hoa hồng hạng Kim cương (%)", type: "number" },
    ],
  },
  {
    id: "collaborator",
    title: "Cộng tác viên",
    description:
      "Chương trình giới thiệu ứng viên: link giới thiệu, hạng, mốc chi. Mức hoa hồng theo hạng và mốc thu chi sửa ở nhóm Phí và hoa hồng.",
    fields: [
      {
        key: "enabled",
        label: "Mở chương trình cộng tác viên",
        type: "bool",
        hint: "Mặc định tắt. Bật rồi vẫn chỉ mở khi Điều khoản và Chính sách bảo mật đã công bố từ bản 1.8.0, Chính sách cookie từ bản 1.1.0.",
      },
      {
        key: "postTemplateFacebook",
        label: "Bài đăng mẫu cho Facebook",
        type: "textarea",
        hint: 'Biến dùng được: {{viTri}}, {{congTy}}, {{luong}}, {{noiLam}}, {{han}}, {{link}}. Dòng thiếu dữ liệu bị bỏ; câu "Mình là cộng tác viên... có thể nhận hoa hồng" luôn được thêm vào cuối.',
      },
      { key: "postTemplateZalo", label: "Bài đăng mẫu cho Zalo", type: "textarea" },
      { key: "postTemplateLinkedin", label: "Bài đăng mẫu cho LinkedIn", type: "textarea" },
      { key: "requireApproval", label: "Cộng tác viên mới phải được duyệt", type: "bool" },
      { key: "attributionDays", label: "Số ngày nhớ link giới thiệu", type: "number" },
      {
        key: "ownershipDays",
        label: "Số ngày giữ quyền giới thiệu với một công ty",
        type: "number",
        hint: "Ứng viên đã được một cộng tác viên giới thiệu thì người khác không được tính trong thời gian này.",
      },
      { key: "linksPerJob", label: "Số link tối đa mỗi tin cho một người", type: "number" },
      {
        key: "jobAlertEnabled",
        label: "Cho cộng tác viên theo dõi việc",
        type: "bool",
        hint: "Cộng tác viên đặt tiêu chí (ngành, nơi làm việc, hoa hồng, lương) để xem việc khớp ngay trong tài khoản. Chỉ chạy khi chương trình đang mở, Điều khoản đã công bố từ bản 2.9.0, Chính sách bảo mật từ bản 2.11.0 và tên pháp nhân đã điền.",
      },
      {
        key: "jobAlertEmailEnabled",
        label: "Gửi email báo việc mới cho người tự bật",
        type: "bool",
        hint: "Mặc định tắt. Bật thì cộng tác viên tự tích ô đồng ý để nhận tối đa một email mỗi ngày (khoảng 9 giờ, trong khung giờ gửi tin) về email đăng nhập; mỗi email có link tắt không cần đăng nhập. Còn cần mục trên đang bật và Chính sách gửi tin đã công bố từ bản 1.12.0. Nên để luật sư rà trước khi bật.",
      },
      { key: "windowDays", label: "Số ngày tính điểm hạng", type: "number" },
      {
        key: "graceDays",
        label: "Số ngày giữ hạng khi kết quả giảm",
        type: "number",
        hint: "Từ 0 đến 180, 0 = xuống hạng ngay. Lên hạng luôn tính ngay. Chỉ xuống hạng khi đã đủ số ngày này và không còn người được giới thiệu nào trong thời gian bảo hành.",
      },
      { key: "silverScore", label: "Điểm lên hạng Bạc", type: "number", hint: "Cần thêm 1 người được mời nhận việc." },
      { key: "goldScore", label: "Điểm lên hạng Vàng", type: "number", hint: "Cần thêm 2 người đi làm." },
      { key: "platinumScore", label: "Điểm lên hạng Bạch kim", type: "number", hint: "Cần thêm 5 người đi làm." },
      { key: "diamondScore", label: "Điểm lên hạng Kim cương", type: "number", hint: "Cần thêm 10 người đi làm." },
      { key: "weightQualified", label: "Điểm mỗi hồ sơ được chọn (rút gọn)", type: "number" },
      { key: "weightInterview", label: "Điểm mỗi lượt được mời phỏng vấn", type: "number" },
      { key: "weightOffer", label: "Điểm mỗi lượt được mời nhận việc", type: "number" },
      { key: "weightOnboard", label: "Điểm mỗi người đi làm", type: "number" },
      { key: "penaltyLeft", label: "Điểm trừ khi nghỉ trong bảo hành", type: "number" },
      {
        key: "qBaselineQualified",
        label: "Tỉ lệ hồ sơ được chọn chuẩn (0-1)",
        type: "number",
        hint: "Dùng tính hệ số chất lượng.",
      },
      { key: "qBaselineInterview", label: "Tỉ lệ được phỏng vấn chuẩn (0-1)", type: "number" },
      { key: "qMin", label: "Hệ số chất lượng thấp nhất", type: "number" },
      { key: "qMax", label: "Hệ số chất lượng cao nhất", type: "number" },
      { key: "qMinSubmissions", label: "Dưới số hồ sơ này thì hệ số = 1", type: "number" },
      {
        key: "taxRatePct",
        label: "Thuế khấu trừ khi chi (%)",
        type: "number",
        hint: "Cần kế toán hoặc luật sư xác nhận trước khi chi thật.",
      },
      { key: "taxThresholdMillion", label: "Khấu trừ khi một lần chi từ (triệu)", type: "number" },
    ],
  },
  {
    id: "headhunt",
    title: "Phân phối tuyển hộ",
    description:
      "Cách chia việc tuyển hộ cho cộng tác viên: ai thấy trước, được chờ bao nhiêu hồ sơ, hồ sơ nào phải duyệt. Chỉ mở khi chương trình cộng tác viên đang mở, Điều khoản đã công bố từ bản 2.5.0, Chính sách bảo mật từ bản 2.6.0 và Chính sách cookie từ bản 1.4.0.",
    fields: [
      {
        key: "enabled",
        label: "Mở kênh Tuyển hộ",
        type: "bool",
        hint: "Mặc định tắt. Tắt thì không tạo lời mời mới; hồ sơ đã giới thiệu vẫn theo dõi và duyệt được.",
      },
      {
        key: "delayDiamondHours",
        label: "Kim cương thấy việc sau (giờ)",
        type: "number",
        hint: "Chỉ áp dụng cho nhóm Chuyên viên và quản lý. Các nhóm khác mở cho mọi hạng ngay.",
      },
      { key: "delayPlatinumHours", label: "Bạch kim thấy việc sau (giờ)", type: "number" },
      { key: "delayGoldHours", label: "Vàng thấy việc sau (giờ)", type: "number" },
      { key: "delaySilverHours", label: "Bạc thấy việc sau (giờ)", type: "number" },
      { key: "delayBronzeHours", label: "Đồng thấy việc sau (giờ)", type: "number" },
      {
        key: "capBronze",
        label: "Đồng: số hồ sơ chờ tối đa mỗi việc",
        type: "number",
        hint: "Tính cả lời mời chưa trả lời và hồ sơ chưa được phản hồi.",
      },
      { key: "capSilver", label: "Bạc: số hồ sơ chờ tối đa mỗi việc", type: "number" },
      { key: "capGold", label: "Vàng: số hồ sơ chờ tối đa mỗi việc", type: "number" },
      { key: "capPlatinum", label: "Bạch kim: số hồ sơ chờ tối đa mỗi việc", type: "number" },
      { key: "capDiamond", label: "Kim cương: số hồ sơ chờ tối đa mỗi việc", type: "number" },
      {
        key: "reviewBronze",
        label: "Duyệt hồ sơ của hạng Đồng",
        type: "bool",
        hint: "Nhà tuyển dụng chỉ thấy hồ sơ sau khi sharejob.vn duyệt ở Cộng tác viên › Duyệt hồ sơ.",
      },
      { key: "reviewSilver", label: "Duyệt hồ sơ của hạng Bạc", type: "bool" },
      { key: "reviewGold", label: "Duyệt hồ sơ của hạng Vàng", type: "bool" },
      { key: "reviewPlatinum", label: "Duyệt hồ sơ của hạng Bạch kim", type: "bool" },
      { key: "reviewDiamond", label: "Duyệt hồ sơ của hạng Kim cương", type: "bool" },
      { key: "reviewSlaHours", label: "Mục tiêu duyệt trong (giờ)", type: "number" },
      {
        key: "reviewRejectReasons",
        label: "Lý do chưa chuyển hồ sơ",
        type: "textarea",
        hint: "Mỗi dòng một lý do. Ứng viên và cộng tác viên đọc được.",
      },
      { key: "inviteHours", label: "Lời mời có hiệu lực (giờ)", type: "number" },
      {
        key: "notifyProgress",
        label: "Gửi email báo cộng tác viên khi hồ sơ sang bước mới",
        type: "bool",
        hint: "Tối đa 3 email mỗi hồ sơ mỗi ngày, không ghi tên ứng viên.",
      },
      {
        key: "slowWarnDays",
        label: "Cảnh báo việc chậm sau (ngày)",
        type: "number",
        hint: "Tính từ lúc mở tuyển hộ mà chưa có hồ sơ đạt.",
      },
      { key: "slowInviteDays", label: "Gợi ý mời đích danh sau (ngày)", type: "number" },
    ],
  },
  {
    id: "payout",
    title: "Ví và rút tiền",
    description:
      "Cộng tác viên lưu tài khoản nhận tiền và gửi yêu cầu rút hoa hồng khả dụng. Tiền chuyển ở ngân hàng, website chỉ ghi nhận. Thuế khấu trừ sửa ở nhóm Cộng tác viên.",
    fields: [
      {
        key: "enabled",
        label: "Mở rút tiền cho cộng tác viên",
        type: "bool",
        hint: "Mặc định tắt. Bật rồi vẫn chỉ mở khi Điều khoản đã công bố từ bản 2.3.0, Chính sách bảo mật từ bản 2.4.0 và đã điền tên pháp nhân.",
      },
      {
        key: "minThousand",
        label: "Số tiền rút tối thiểu (nghìn đồng)",
        type: "number",
        hint: "0 = không đặt mức tối thiểu.",
      },
      {
        key: "payoutDays",
        label: "Ngày chi trong tháng",
        hint: "Cách nhau bằng dấu phẩy, từ 1 đến 28, ví dụ 10, 25. Để trống = chi bất cứ ngày nào.",
      },
      {
        key: "requireIdentity",
        label: "Bắt xác minh danh tính trước khi rút",
        type: "bool",
        hint: "Cộng tác viên phải nhập họ tên và số CCCD mới gửi được yêu cầu, và Chủ sở hữu phải đối chiếu xong mới ghi được đã chuyển. Cần bật bước nhập danh tính cộng tác viên ở nhóm Xác minh danh tính.",
      },
      {
        key: "banks",
        label: "Ngân hàng nhận chi",
        type: "textarea",
        hint: "Mỗi dòng một ngân hàng. Cộng tác viên chỉ chọn được trong danh sách này.",
      },
      { key: "notifyCollaborator", label: "Gửi email báo cộng tác viên", type: "bool" },
      {
        key: "notifyStaff",
        label: "Gửi email báo hộp thư hỗ trợ khi có yêu cầu rút",
        type: "bool",
        hint: "Gửi tới email hỗ trợ ở nhóm Website. Email không có số tiền hay tài khoản.",
      },
    ],
  },
  {
    id: "recruiting",
    title: "Tuyển hộ",
    description:
      "Doanh nghiệp đăng ký tuyển hộ và quản trị viên đăng tin hộ: chỉ mở khi Điều khoản và Chính sách bảo mật đã công bố từ bản 2.0.0. Form đặt đơn khu công nghiệp: chỉ mở khi Chính sách bảo mật đã công bố từ bản 2.1.0. Mức phí, số người tối thiểu và mốc thu sửa ở nhóm Phí và hoa hồng.",
    fields: [
      {
        key: "requestEnabled",
        label: "Cho doanh nghiệp đăng ký tuyển hộ",
        type: "bool",
        hint: "Mặc định tắt. Doanh nghiệp thấy nút Đăng ký tuyển hộ trên tin đang hiển thị.",
      },
      {
        key: "onBehalfEnabled",
        label: "Cho quản trị viên đăng tin hộ doanh nghiệp",
        type: "bool",
        hint: "Mặc định tắt. Gồm cả việc sharejob.vn nhận hồ sơ thay doanh nghiệp chưa có tài khoản.",
      },
      {
        key: "orderEnabled",
        label: "Nhận đơn đặt khu công nghiệp",
        type: "bool",
        hint: "Form ở trang Nhà tuyển dụng, không cần đăng nhập. Xem đơn ở Đơn đặt tuyển dụng.",
      },
      {
        key: "orderRetentionDays",
        label: "Giữ đơn đặt trong (ngày)",
        type: "number",
        hint: "Quá số ngày này đơn và thông tin liên hệ bị xoá. Số này hiện trong câu đồng ý và Chính sách bảo mật.",
      },
    ],
  },
  {
    id: "cvReview",
    title: "Chấm CV",
    description: "Chấm hồ sơ theo 6 tiêu chí bằng quy tắc chạy trên máy chủ, không gọi AI.",
    fields: [
      { key: "enabled", label: "Bật tính năng Chấm CV", type: "bool" },
      {
        key: "fileUploadEnabled",
        label: "Cho chấm tệp CV có sẵn",
        hint: "Ứng viên tải tệp PDF hoặc Word (tối đa 5 MB). Tệp chỉ được đọc để chấm rồi bỏ: không lưu, không gửi cho AI. Chỉ mở khi Điều khoản và Chính sách bảo mật đã công bố từ bản 1.7.0.",
        type: "bool",
      },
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
    id: "cvImport",
    title: "Đọc CV và phân loại",
    saveLabel: "Lưu cài đặt đọc CV",
    description:
      "Đọc tệp CV của ứng viên để điền sẵn form Hồ sơ và ghi nhãn cấp bậc, nhóm ứng viên cho hồ sơ đã lưu. Chạy bằng quy tắc ngay trên máy chủ, không gửi gì cho nhà cung cấp AI; ảnh chụp được chuyển thành chữ bằng phần mềm nhận dạng ký tự (OCR) cài sẵn trên máy chủ. Ứng viên xem được nhãn của mình, tự chọn lại cấp bậc và nhóm, hoặc chọn không phân loại.",
    fields: [
      {
        key: "enabled",
        label: "Cho điền hồ sơ từ tệp CV",
        type: "bool",
        hint: `Ứng viên tải tệp PDF hoặc Word (tối đa ${CV_UPLOAD_MAX_BYTES / 1024 / 1024} MB) ở trang Hồ sơ. Tệp chỉ được đọc để điền form rồi bỏ: không lưu, không gửi cho nhà cung cấp AI. Chỉ mở khi Điều khoản đã công bố từ bản ${CV_IMPORT_MIN_TERMS_VERSION} và Chính sách bảo mật từ bản ${CV_IMPORT_MIN_PRIVACY_VERSION}.`,
      },
      {
        key: "imageEnabled",
        label: "Nhận cả ảnh chụp CV",
        type: "bool",
        hint: `Nhận dạng chữ trong ảnh PNG, JPG, WebP ngay trên máy chủ (tối đa ${CV_IMPORT_MAX_IMAGES} ảnh, tổng ${CV_IMPORT_MAX_IMAGE_BYTES / 1024 / 1024} MB mỗi lần; mỗi tài khoản 15 ảnh mỗi ngày). Việc này tốn CPU: tắt nếu máy chủ yếu.`,
      },
      {
        key: "classifyEnabled",
        label: "Ghi nhãn phân loại khi lưu hồ sơ",
        type: "bool",
        hint: "Mặc định tắt. Nhãn gồm cấp bậc và nhóm ứng viên, tính từ chức danh và số năm kinh nghiệm trong hồ sơ; chuyên viên dùng để lọc Kho ứng viên (chỉ người đã tự tham gia kho). Cùng điều kiện về văn bản như trên. Khi bật, hồ sơ đã lưu từ trước cũng được ghi nhãn dần (chỉ của người đã đồng ý bản Điều khoản mới). Tắt thì nhãn đã ghi không hiện ở đâu nữa và bộ lọc theo nhãn ở Kho ứng viên được ẩn.",
      },
      {
        key: "juniorMaxYears",
        label: "Nhân viên: tới hết số năm kinh nghiệm này",
        type: "number",
        hint: "Từ 1 đến 5. Dưới 1 năm là Mới tốt nghiệp.",
      },
      {
        key: "seniorMinYears",
        label: "Chuyên viên cao cấp: từ số năm này",
        type: "number",
        hint: "Từ 2 đến 15, phải lớn hơn mốc nhân viên. Khoảng giữa hai mốc là Chuyên viên.",
      },
      {
        key: "internWords",
        label: "Từ chỉ vị trí thực tập",
        type: "textarea",
        hint: "Cách nhau bằng dấu phẩy. Thêm dấu ^ trước một từ (ví dụ ^quản lý) để chỉ khớp khi chức danh BẮT ĐẦU bằng từ đó.",
      },
      {
        key: "seniorWords",
        label: "Từ chỉ cấp cao",
        type: "textarea",
        hint: "Cách nhau bằng dấu phẩy, dùng được dấu ^.",
      },
      {
        key: "leadWords",
        label: "Từ chỉ trưởng nhóm",
        type: "textarea",
        hint: "Cách nhau bằng dấu phẩy, dùng được dấu ^.",
      },
      {
        key: "managerWords",
        label: "Từ chỉ quản lý",
        type: "textarea",
        hint: "Cách nhau bằng dấu phẩy, dùng được dấu ^.",
      },
      {
        key: "workerWords",
        label: "Từ chỉ lao động phổ thông",
        type: "textarea",
        hint: "Cách nhau bằng dấu phẩy, dùng được dấu ^. Chức danh có các từ này vào nhóm Lao động phổ thông. Từ nhiều nghĩa (bảo vệ, đóng gói, giao hàng) nên để dấu ^ để không gán nhầm.",
      },
      {
        key: "technicianWords",
        label: "Từ chỉ kỹ thuật viên",
        type: "textarea",
        hint: "Cách nhau bằng dấu phẩy, dùng được dấu ^. Chức danh có các từ này vào nhóm Kỹ thuật viên.",
      },
    ],
  },
  {
    id: "talentPool",
    title: "Kho ứng viên",
    description:
      "Ứng viên tự tích ô đồng ý để chuyên viên tuyển dụng của sharejob.vn xem hồ sơ đã lưu và liên hệ khi có việc phù hợp. Xem danh sách ở mục Kho ứng viên. Hồ sơ trong kho không dùng cho AI, chiến dịch gửi tin, nhà tuyển dụng hay cộng tác viên.",
    fields: [
      {
        key: "enabled",
        label: "Mở kho ứng viên",
        type: "bool",
        hint: `Mặc định tắt. Chỉ mở thật khi Điều khoản đã công bố từ bản ${TALENT_POOL_MIN_TERMS_VERSION}, Chính sách bảo mật từ bản ${TALENT_POOL_MIN_PRIVACY_VERSION} và tên pháp nhân đã điền. Tắt thì không nhận người mới và không xem được hồ sơ; ứng viên vẫn rời kho được.`,
      },
      {
        key: "maxMonths",
        label: "Mỗi lần đồng ý có hiệu lực (tháng)",
        type: "number",
        hint: "Từ 3 đến 24. Hết hạn mà ứng viên không gia hạn thì hồ sơ tự ra khỏi kho. Con số nằm trong câu đồng ý: đổi số chỉ áp dụng cho lần đồng ý sau, người đã tham gia giữ hạn cũ.",
      },
      {
        key: "viewMaxPerDay",
        label: "Số liên hệ mỗi quản trị viên được xem một ngày",
        type: "number",
        hint: "Từ 1 đến 500. Đọc phần nghề nghiệp của hồ sơ thì không tính; mỗi lượt xem họ tên và liên hệ ghi nhật ký và ứng viên thấy số lần.",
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
    id: "accountVerification",
    title: "Xác minh số điện thoại",
    description:
      "Mã gửi qua Zalo, cho ứng viên và cộng tác viên. Kết nối AI có luồng xác minh riêng ở mục MCP; xác minh doanh nghiệp là mục riêng ở menu Tuyển dụng.",
    fields: [
      {
        key: "phoneEnabled",
        label: "Mở xác minh số điện thoại",
        type: "bool",
        hint: "Mặc định tắt. Chỉ mở thật khi mẫu ZNS phone_otp đã được Zalo duyệt và Chính sách bảo mật đã công bố đủ mới (xem danh sách kiểm tra bên dưới).",
      },
      {
        key: "dailyOtpBudget",
        label: "Trần số mã gửi trong 24 giờ (toàn hệ thống)",
        type: "number",
        hint: "Từ 10 đến 100.000. Đủ trần thì ngừng gửi mã xác minh tài khoản tới hết 24 giờ, để không bị lợi dụng đốt phí ZNS.",
      },
    ],
  },
  {
    id: "identity",
    title: "Xác minh danh tính",
    description:
      "Hai bước nhập số CCCD (căn cước công dân), mặc định đóng: xác minh hộ kinh doanh và danh tính cộng tác viên. Số được mã hoá, chỉ Chủ sở hữu xem được và mỗi lần xem ghi nhật ký.",
    fields: [
      {
        key: "householdEnabled",
        label: "Mở xác minh hộ kinh doanh bằng CCCD",
        type: "bool",
        hint: "Mặc định tắt. Chỉ mở thật khi Điều khoản và Chính sách bảo mật đã công bố từ bản nêu việc này (xem danh sách kiểm tra bên dưới).",
      },
      {
        key: "householdMaxDays",
        label: "Số ngày tối đa lưu số CCCD chờ xử lý",
        type: "number",
        hint: "Từ 1 đến 90. Số bị xoá ngay khi Chủ sở hữu xử lý hồ sơ, hoặc sau số ngày này nếu chưa xử lý. Câu đồng ý và Chính sách bảo mật lấy đúng số này.",
      },
      {
        key: "collaboratorEnabled",
        label: "Mở bước nhập danh tính cộng tác viên",
        type: "bool",
        hint: "Mặc định tắt. Chỉ bật khi chương trình cộng tác viên đã có chi trả và cần đối chiếu danh tính trước khi trả.",
      },
      {
        key: "collaboratorMaxMonths",
        label: "Số tháng tối đa lưu danh tính cộng tác viên",
        type: "number",
        hint: "Từ 1 đến 60. Quá hạn kể từ lúc cộng tác viên nhập thì họ tên và số CCCD tự xoá. Câu đồng ý và Chính sách bảo mật lấy đúng số này.",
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

export function SettingsForm({
  initial,
  queue,
  phoneChecks,
  identityChecks,
  tracking,
}: {
  initial: Values;
  queue: Record<string, unknown>;
  phoneChecks: PhoneChecks;
  identityChecks: IdentityChecks;
  tracking: TrackingSummary;
}) {
  const [active, setActive] = React.useState<EditableSettingGroup | typeof TRACKING_TAB>(GROUPS[0].id);
  const group = GROUPS.find((g) => g.id === active);
  const tabClass = (on: boolean) =>
    cn(
      "rounded-4xl px-4 py-2 text-left text-sm font-medium whitespace-nowrap text-muted-foreground hover:bg-muted",
      on && "bg-card text-foreground shadow-sm ring-1 ring-border",
    );
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[220px_1fr]">
      <nav aria-label="Nhóm cài đặt" className="flex gap-1 overflow-x-auto lg:flex-col">
        {GROUPS.map((g, i) => (
          <React.Fragment key={g.id}>
            <button
              type="button"
              onClick={() => setActive(g.id)}
              aria-current={active === g.id ? "page" : undefined}
              className={tabClass(active === g.id)}
            >
              {g.title}
            </button>
            {/* Đặt ngay sau "Website": mã theo dõi là thứ hay được tìm trong Cài đặt */}
            {i === 0 ? (
              <button
                type="button"
                onClick={() => setActive(TRACKING_TAB)}
                aria-current={active === TRACKING_TAB ? "page" : undefined}
                className={tabClass(active === TRACKING_TAB)}
              >
                Mã theo dõi
              </button>
            ) : null}
          </React.Fragment>
        ))}
      </nav>
      <div className="flex flex-col gap-6">
        {group ? <GroupForm key={group.id} group={group} initial={initial[group.id] ?? {}} /> : null}
        {active === TRACKING_TAB ? <TrackingCard items={tracking} /> : null}
        {group?.id === "accountVerification" ? (
          <PhoneChecklist checks={phoneChecks} onOpenCompany={() => setActive("company")} />
        ) : null}
        {group?.id === "identity" ? (
          <IdentityChecklist checks={identityChecks} onOpenCompany={() => setActive("company")} />
        ) : null}
        {group?.id === "features" ? (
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
                  {errors[f.key] ? (
                    <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
                      {errors[f.key]}
                    </p>
                  ) : null}
                </div>
                <Switch
                  id={id}
                  aria-invalid={errors[f.key] ? true : undefined}
                  aria-describedby={
                    [f.hint ? `${id}-hint` : "", errors[f.key] ? `${id}-error` : ""].join(" ").trim() || undefined
                  }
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
          {group.saveLabel ?? `Lưu ${group.title.toLowerCase()}`}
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

/** Trang Chính sách chỉ Chủ sở hữu vào được, người khác thấy lời nhắc thay cho nút. */
function OpenLegal({ allowed }: { allowed: boolean }) {
  if (!allowed) return <span className="text-xs text-muted-foreground">Nhờ Chủ sở hữu công bố</span>;
  return (
    <Button asChild variant="outline" size="sm">
      <Link href="/admin/chinh-sach">Mở Chính sách</Link>
    </Button>
  );
}

/** Danh sách kiểm tra cho hai công tắc nhập số CCCD: công tắc bật mà thiếu điều kiện thì bước đó vẫn đóng. */
function IdentityChecklist({ checks, onOpenCompany }: { checks: IdentityChecks; onOpenCompany: () => void }) {
  const docRow = (title: string, ok: boolean, version: string | null) => (
    <li className="flex flex-wrap items-center justify-between gap-2">
      <span className="flex min-w-0 flex-1 basis-64 flex-col">
        <span className="font-medium">
          {title} đã công bố từ {IDENTITY_MIN_DOC_VERSION}
        </span>
        <span className="text-muted-foreground">
          {version ? `Bản đang công bố: ${version}.` : `Chưa công bố bản ${title} nào.`} Bản này nêu việc thu số CCCD
          (mục đích, căn cứ đồng ý, người xem, thời hạn lưu); chưa có thì không nhận số.
        </span>
      </span>
      <span className="flex items-center gap-2">
        <ToneBadge tone={ok ? "success" : "danger"}>
          {ok ? "Đã công bố" : version ? "Chưa đủ mới" : "Chưa công bố"}
        </ToneBadge>
        {ok ? null : <OpenLegal allowed={checks.canOpenLegal} />}
      </span>
    </li>
  );
  return (
    <section className="rounded-2xl border bg-card p-5 text-sm" aria-labelledby="identity-checks-title">
      <h2 id="identity-checks-title" className="font-semibold">
        Điều kiện để mở
      </h2>
      <ul className="mt-3 flex flex-col gap-3">
        <li className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex min-w-0 flex-1 basis-64 flex-col">
            <span className="font-medium">Tên pháp nhân đã điền</span>
            <span className="text-muted-foreground">
              Câu đồng ý nêu tên bên xử lý số CCCD, và mã băm của đúng câu đó được lưu làm bằng chứng nên không được để
              chữ giữ chỗ.
            </span>
          </span>
          <span className="flex items-center gap-2">
            <ToneBadge tone={checks.companyOk ? "success" : checks.devFallback ? "warning" : "danger"}>
              {checks.companyOk ? "Đã điền" : checks.devFallback ? "Dùng bản thử" : "Chưa điền"}
            </ToneBadge>
            {checks.companyOk ? null : (
              <Button type="button" variant="outline" size="sm" onClick={onOpenCompany}>
                Mở Thông tin pháp nhân
              </Button>
            )}
          </span>
        </li>
        {docRow("Điều khoản dịch vụ", checks.termsOk, checks.termsVersion)}
        {docRow("Chính sách bảo mật", checks.privacyOk, checks.privacyVersion)}
        <li className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-medium">Hộ kinh doanh (số CCCD của chủ hộ)</span>
          <ToneBadge tone={checks.householdOpen ? "success" : "warning"}>
            {checks.householdOpen ? "Đang mở với người dùng" : "Đang đóng với người dùng"}
          </ToneBadge>
        </li>
        <li className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-medium">Danh tính cộng tác viên</span>
          <ToneBadge tone={checks.collaboratorOpen ? "success" : "warning"}>
            {checks.collaboratorOpen ? "Đang mở với người dùng" : "Đang đóng với người dùng"}
          </ToneBadge>
        </li>
      </ul>
    </section>
  );
}

/** Mục "Mã theo dõi": tình trạng từng nền tảng và đường sang trang nhập mã. */
function TrackingCard({ items }: { items: TrackingSummary }) {
  return (
    <section
      className="flex flex-col gap-5 rounded-2xl border bg-card p-5 md:p-6"
      aria-labelledby="tracking-card-title"
    >
      <div className="flex flex-col gap-1">
        <h2 id="tracking-card-title" className="text-base font-semibold">
          Mã theo dõi
        </h2>
        <p className="text-sm text-muted-foreground">
          Mã kết nối của Google Analytics 4, Google Tag Manager, Meta Pixel và TikTok Pixel. Các công cụ này chỉ chạy
          khi người xem đồng ý cookie tương ứng.
        </p>
      </div>
      <ul className="flex flex-col divide-y text-sm">
        {items.map((p) => (
          <li key={p.name} className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0">
            <span className="flex min-w-0 flex-col">
              <span className="font-medium">{p.name}</span>
              <span className="font-mono text-xs text-muted-foreground">{p.id ?? "Chưa có mã"}</span>
            </span>
            <ToneBadge tone={p.state === "running" ? "success" : p.state === "invalid" ? "danger" : "neutral"}>
              {p.state === "running" ? "Đang chạy" : p.state === "invalid" ? "Bật nhưng mã chưa đúng" : "Đang tắt"}
            </ToneBadge>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 flex-1 basis-64 text-sm text-muted-foreground">
          Dán mã, bật tắt từng nền tảng, nhập token Conversions API và gửi sự kiện thử ở trang Theo dõi &amp; chuyển
          đổi.
        </p>
        <Button asChild variant="brand" size="lg">
          <Link href="/admin/theo-doi">Mở trang nhập mã</Link>
        </Button>
      </div>
    </section>
  );
}

/** Danh sách kiểm tra cho công tắc xác minh số điện thoại: công tắc bật mà thiếu điều kiện thì bước này vẫn đóng. */
function PhoneChecklist({ checks, onOpenCompany }: { checks: PhoneChecks; onOpenCompany: () => void }) {
  const templateReady = checks.template.problem === null;
  const open = checks.open;
  return (
    <section className="rounded-2xl border bg-card p-5 text-sm" aria-labelledby="phone-checks-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="phone-checks-title" className="font-semibold">
          Điều kiện để mở
        </h2>
        <ToneBadge tone={open ? "success" : "warning"}>
          {open ? "Đang mở với người dùng" : "Đang đóng với người dùng"}
        </ToneBadge>
      </div>
      <ul className="mt-3 flex flex-col gap-3">
        <li className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex min-w-0 flex-1 basis-64 flex-col">
            <span className="font-medium">Tên pháp nhân đã điền</span>
            <span className="text-muted-foreground">
              Câu đồng ý nêu tên bên xử lý số điện thoại, và mã băm của đúng câu đó được lưu làm bằng chứng nên không
              được để chữ giữ chỗ.
            </span>
          </span>
          <span className="flex items-center gap-2">
            <ToneBadge tone={checks.companyOk ? "success" : checks.devFallback ? "warning" : "danger"}>
              {checks.companyOk ? "Đã điền" : checks.devFallback ? "Dùng bản thử" : "Chưa điền"}
            </ToneBadge>
            {checks.companyOk ? null : (
              <Button type="button" variant="outline" size="sm" onClick={onOpenCompany}>
                Mở Thông tin pháp nhân
              </Button>
            )}
          </span>
        </li>
        <li className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex min-w-0 flex-1 basis-64 flex-col">
            <span className="font-medium">Mẫu ZNS phone_otp dùng được</span>
            {templateReady ? null : (
              <span className="text-muted-foreground">
                {checks.template.problem}
                {checks.devFallback ? " Môi trường thử nghiệm: mã được in ra console máy chủ, không gửi thật." : ""}
              </span>
            )}
          </span>
          <span className="flex items-center gap-2">
            <ToneBadge tone={templateReady ? "success" : checks.devFallback ? "warning" : "danger"}>
              {templateReady ? "Đã sẵn sàng" : checks.devFallback ? "Dùng bản thử" : "Chưa sẵn sàng"}
            </ToneBadge>
            {templateReady ? null : (
              <Button asChild variant="outline" size="sm">
                <Link href={checks.template.id ? `/admin/mau-tin/${checks.template.id}` : "/admin/mau-tin"}>
                  Mở Mẫu tin
                </Link>
              </Button>
            )}
          </span>
        </li>
        <li className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex min-w-0 flex-1 basis-64 flex-col">
            <span className="font-medium">Chính sách bảo mật đã công bố từ {PHONE_VERIFY_MIN_DOC_VERSION}</span>
            <span className="text-muted-foreground">
              {checks.privacyVersion
                ? `Bản đang công bố: ${checks.privacyVersion}.`
                : "Chưa công bố bản Chính sách bảo mật nào."}{" "}
              Bản này nêu mục đích xác minh tài khoản; chưa có thì không gửi mã và không nhắc xác minh.
            </span>
          </span>
          <span className="flex items-center gap-2">
            <ToneBadge tone={checks.privacyOk ? "success" : "danger"}>
              {checks.privacyOk ? "Đã công bố" : checks.privacyVersion ? "Chưa đủ mới" : "Chưa công bố"}
            </ToneBadge>
            {checks.privacyOk ? null : <OpenLegal allowed={checks.canOpenLegal} />}
          </span>
        </li>
      </ul>
    </section>
  );
}
