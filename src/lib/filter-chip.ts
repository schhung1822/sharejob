/** Kiểu chung của nút lọc dạng liên kết ở khu thành viên và khu quản trị: nút đang chọn nền đậm, cao tối thiểu 40px. */
export const filterChip = (on: boolean): string =>
  `inline-flex min-h-10 items-center gap-1.5 rounded-4xl px-4 py-2 text-sm font-semibold ${on ? "bg-foreground text-background" : "border bg-card hover:bg-muted"}`;
