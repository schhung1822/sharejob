/**
 * Bộ câu hỏi khảo sát mặc định cho ba vai trò (bản đề xuất ở docs/roles-onboarding.md mục 3).
 * Chỉ là dữ liệu seed: `pnpm db:seed` nạp khi bảng còn trống, sau đó sửa hoàn toàn ở Admin › Khảo sát.
 * Không hỏi giới tính, hôn nhân, quê quán, sức khoẻ; không có câu hỏi nào gửi cho AI.
 */
import type { AccountRole } from "@/lib/account-role";
import type { SurveyKind, SurveySource } from "@/lib/survey";

export type DefaultSurveyQuestion = {
  key: string;
  label: string;
  hint?: string;
  kind: SurveyKind;
  required?: boolean;
  maxSelect?: number;
  source?: SurveySource;
  /** Chỉ cho source CUSTOM: nhãn đáp án, giá trị sinh từ nhãn khi nạp */
  options?: string[];
};

export const DEFAULT_SURVEYS: Record<AccountRole, DefaultSurveyQuestion[]> = {
  CANDIDATE: [
    {
      key: "stage",
      label: "Bạn đang ở giai đoạn nào?",
      kind: "SINGLE",
      required: true,
      options: ["Cần việc ngay", "Đang xem cơ hội", "Đang đi làm, cân nhắc đổi", "Sinh viên tìm thực tập"],
    },
    {
      key: "fields",
      label: "Bạn muốn làm ngành nào?",
      hint: "Chọn tối đa 3 ngành.",
      kind: "MULTI",
      required: true,
      maxSelect: 3,
      source: "FIELDS",
    },
    {
      key: "provinces",
      label: "Bạn muốn làm ở đâu?",
      hint: "Chọn tối đa 3 nơi, gồm cả làm việc từ xa.",
      kind: "MULTI",
      required: true,
      maxSelect: 3,
      source: "PROVINCES",
    },
    { key: "experience", label: "Bạn có bao nhiêu kinh nghiệm?", kind: "SINGLE", required: true, source: "EXPERIENCE" },
    { key: "salary", label: "Mức lương mong muốn?", kind: "SINGLE", source: "SALARY" },
    {
      key: "start",
      label: "Bao giờ bạn bắt đầu được?",
      kind: "SINGLE",
      options: ["Ngay", "Trong 1 tháng", "Từ 1 đến 3 tháng", "Chưa rõ"],
    },
    {
      key: "source",
      label: "Bạn biết sharejob.vn từ đâu?",
      kind: "SINGLE",
      options: ["Google", "Facebook", "Zalo", "TikTok", "Bạn bè", "Trường học", "Cộng tác viên", "Khác"],
    },
  ],
  EMPLOYER: [
    {
      key: "position",
      label: "Công việc của bạn ở công ty?",
      kind: "SINGLE",
      required: true,
      options: ["Chủ hoặc giám đốc", "Nhân sự, tuyển dụng", "Quản lý bộ phận", "Khác"],
    },
    {
      key: "size",
      label: "Công ty có bao nhiêu người?",
      kind: "SINGLE",
      required: true,
      options: ["1 - 9 người", "10 - 49 người", "50 - 199 người", "200 - 999 người", "Từ 1.000 người"],
    },
    {
      key: "fields",
      label: "Đang cần tuyển nhóm nào?",
      hint: "Chọn tối đa 3 ngành.",
      kind: "MULTI",
      required: true,
      maxSelect: 3,
      source: "FIELDS",
    },
    {
      key: "headcount",
      label: "Cần khoảng bao nhiêu người trong 3 tháng tới?",
      kind: "SINGLE",
      required: true,
      options: ["1 - 2 người", "3 - 10 người", "11 - 49 người", "Từ 50 người"],
    },
    {
      key: "provinces",
      label: "Tuyển ở đâu?",
      hint: "Chọn tối đa 5 nơi.",
      kind: "MULTI",
      required: true,
      maxSelect: 5,
      source: "PROVINCES",
    },
    {
      key: "channels",
      label: "Đang tuyển bằng cách nào?",
      hint: "Chọn được nhiều cách.",
      kind: "MULTI",
      maxSelect: 6,
      options: [
        "Trang tuyển dụng",
        "Mạng xã hội",
        "Nhân viên giới thiệu",
        "Công ty headhunt",
        "Treo tin tại nhà máy, khu công nghiệp",
        "Chưa có",
      ],
    },
    {
      key: "pain",
      label: "Khó nhất hiện nay là gì?",
      kind: "SINGLE",
      options: [
        "Ít hồ sơ",
        "Hồ sơ không phù hợp",
        "Tốn thời gian sàng lọc",
        "Ứng viên không đến phỏng vấn hoặc không đi làm",
        "Chi phí cao",
      ],
    },
    {
      key: "services",
      label: "Bạn quan tâm dịch vụ nào?",
      hint: 'Dịch vụ ghi "sắp ra mắt" chưa mở, chúng tôi chỉ ghi nhận bạn quan tâm.',
      kind: "MULTI",
      maxSelect: 3,
      options: [
        "Đăng tin miễn phí",
        "Tuyển hộ, trả phí khi có người (sắp ra mắt)",
        "Tuyển số lượng lớn cho khu công nghiệp (sắp ra mắt)",
      ],
    },
  ],
  COLLABORATOR: [
    {
      key: "mode",
      label: "Bạn tham gia theo dạng nào?",
      kind: "SINGLE",
      required: true,
      options: ["Giới thiệu người quen", "Tuyển dụng tự do", "Công ty dịch vụ tuyển dụng"],
    },
    {
      key: "specialty",
      label: "Chuyên ngành của bạn?",
      hint: "Chọn tối đa 2.",
      kind: "MULTI",
      required: true,
      maxSelect: 2,
      options: [
        "IT và Công nghệ",
        "Tài chính - Ngân hàng - Bảo hiểm",
        "Sales và Marketing",
        "Sản xuất - Kỹ thuật",
        "Vận hành - Logistics - Bán lẻ",
        "Campus và Fresher",
        "Quản lý cấp cao",
      ],
    },
    {
      key: "experience",
      label: "Kinh nghiệm tuyển dụng?",
      kind: "SINGLE",
      required: true,
      options: ["Chưa có", "Dưới 1 năm", "1 - 3 năm", "Trên 3 năm"],
    },
    {
      key: "provinces",
      label: "Bạn hoạt động ở đâu?",
      hint: "Chọn tối đa 3 nơi.",
      kind: "MULTI",
      required: true,
      maxSelect: 3,
      source: "PROVINCES",
    },
    {
      key: "hours",
      label: "Mỗi tuần dành được bao lâu?",
      kind: "SINGLE",
      required: true,
      options: ["Dưới 5 giờ", "5 - 15 giờ", "15 - 30 giờ", "Toàn thời gian"],
    },
    {
      key: "channels",
      label: "Bạn tìm ứng viên từ đâu?",
      hint: "Chọn được nhiều nguồn.",
      kind: "MULTI",
      maxSelect: 5,
      options: [
        "Bạn bè, đồng nghiệp cũ",
        "Nhóm Zalo, Facebook",
        "LinkedIn",
        "Trường học, câu lạc bộ",
        "Khu vực quanh khu công nghiệp",
      ],
    },
    {
      key: "volume",
      label: "Mỗi tháng giới thiệu được khoảng bao nhiêu người?",
      kind: "SINGLE",
      options: ["1 - 5 người", "6 - 20 người", "Trên 20 người"],
    },
    {
      key: "link",
      label: "Link hồ sơ nghề nghiệp (nếu có)",
      hint: "Chỉ nhập trang hồ sơ nghề nghiệp công khai (ví dụ LinkedIn, TopCV). Không nhập đường dẫn Facebook hay Zalo cá nhân, tệp trên Drive hay ảnh giấy tờ. Chúng tôi lưu mã hoá, chỉ dùng để xét hồ sơ khi chương trình mở, và bạn xoá được bất cứ lúc nào.",
      kind: "URL",
    },
  ],
};
