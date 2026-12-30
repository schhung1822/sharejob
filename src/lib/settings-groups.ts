/**
 * Nhóm sửa được ở Admin › Cài đặt. Một nguồn cho cả form (`GroupDef.id` phải thuộc danh sách này, nếu không typecheck
 * báo lỗi) và action lưu - từng thiếu "collaborator" ở action nên bấm Lưu chỉ báo "Thông tin chưa hợp lệ".
 */
export const EDITABLE_SETTING_GROUPS = [
  "site",
  "company",
  "messaging",
  "retention",
  "ai",
  "data",
  "features",
  "map",
  "jobs",
  "partner",
  "collaborator",
  "headhunt",
  "payout",
  "recruiting",
  "cvReview",
  "cvImport",
  "talentPool",
  "survey",
  "accountVerification",
  "identity",
] as const;

export type EditableSettingGroup = (typeof EDITABLE_SETTING_GROUPS)[number];
