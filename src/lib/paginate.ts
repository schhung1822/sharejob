/** Chia trang cho danh sách đã tải sẵn ở trình duyệt. Trang đếm từ 0; trang vượt quá thì kéo về trang cuối. */
export type Page<T> = {
  items: T[];
  page: number;
  pages: number;
  /** Thứ tự mục đầu và cuối đang hiện (đếm từ 1); 0 khi danh sách rỗng */
  from: number;
  to: number;
  total: number;
};

export function paginate<T>(items: readonly T[], page: number, size: number): Page<T> {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(0, Math.trunc(page) || 0), pages - 1);
  const start = current * size;
  return {
    items: items.slice(start, start + size),
    page: current,
    pages,
    from: items.length ? start + 1 : 0,
    to: Math.min(items.length, start + size),
    total: items.length,
  };
}
