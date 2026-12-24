import { ACCOUNT_ROLES, ROLE_INFO } from "@/lib/account-role";

/** Các mục của trang Admin › Người dùng, chia theo vai trò. Một tài khoản có hai vai trò nằm ở cả hai mục. */
export const USER_TABS = [
  { id: "ALL", label: "Tất cả", noun: "người dùng" },
  ...ACCOUNT_ROLES.map((id) => ({ id, label: ROLE_INFO[id].label, noun: ROLE_INFO[id].label.toLowerCase() })),
  { id: "ADMIN", label: "Quản trị viên", noun: "quản trị viên" },
  { id: "NONE", label: "Chưa chọn vai trò", noun: "người chưa chọn vai trò" },
] as const;
export type UserTab = (typeof USER_TABS)[number]["id"];

export function userTabOf(value: string | undefined): UserTab {
  return USER_TABS.find((t) => t.id === value)?.id ?? "ALL";
}

/** Bộ lọc có nghĩa với mọi vai trò: đổi mục thì giữ lại. */
const COMMON_PARAMS = [
  "q",
  "tag",
  "consent",
  "status",
  "from",
  "to",
  "createdFrom",
  "createdTo",
  "channel",
  "utmSource",
  "utmCampaign",
];

/** Bộ lọc theo hồ sơ xin việc chỉ có ở mục Tất cả và Ứng viên. */
export const hasCandidateFilters = (tab: UserTab) => tab === "ALL" || tab === "CANDIDATE";

/** Link sang một mục: giữ bộ lọc còn dùng được, bỏ số trang và bộ lọc hồ sơ không còn ý nghĩa. */
export function userTabHref(tab: UserTab, params: Record<string, string | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (!v || k === "page" || k === "role") continue;
    if (!hasCandidateFilters(tab) && !COMMON_PARAMS.includes(k)) continue;
    sp.set(k, v);
  }
  if (tab !== "ALL") sp.set("role", tab);
  const q = sp.toString();
  return `/admin/nguoi-dung${q ? `?${q}` : ""}`;
}
