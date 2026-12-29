/** Nhóm menu đã gập, lưu dạng JSON trong localStorage. Dữ liệu hỏng hoặc bị sửa tay thì coi như chưa gập gì. */
export function parseCollapsed(raw: string | null): string[] {
  try {
    const value: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

export function toggleCollapsed(collapsed: readonly string[], label: string): string[] {
  return collapsed.includes(label) ? collapsed.filter((l) => l !== label) : [...collapsed, label];
}
