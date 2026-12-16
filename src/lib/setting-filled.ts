/** Giá trị cài đặt đã được điền thật chưa? Mặc định khi seed có dạng "[Tên pháp nhân]" - không đưa lên trang hay vào văn bản. */
export function isFilled(value: string | null | undefined): value is string {
  const v = (value ?? "").trim();
  return v !== "" && !/^\[.*\]$/.test(v);
}
