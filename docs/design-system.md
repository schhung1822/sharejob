# Design system - noti.vn

Áp dụng cho **giao diện web** (ứng viên + admin). Không áp dụng cho nội dung CV in ra (xem `new-cv-template` skill).

## 1. Nền tảng

- shadcn/ui, style `radix-maia`, `baseColor: neutral`, `menuAccent: subtle`, Tailwind CSS v4 (`@theme inline`).
- Icon: **chỉ Hugeicons** (`@hugeicons/react` + `@hugeicons/core-free-icons`), `strokeWidth={2}`, size mặc định 16/20. Không dùng lucide (hook chặn). Khi thêm component shadcn sinh ra import lucide → thay bằng Hugeicons tương đương.
- Font: Inter (`subsets: ["latin", "vietnamese"]`) cho mọi chữ; Geist Mono cho mã, ID, API key đã che, số kỹ thuật (token, latency). Bật `font-variant-numeric: tabular-nums` trong bảng số.
- Theme: `next-themes`, `defaultTheme="system"`, phím `d` đổi sáng/tối (bỏ qua khi đang gõ trong input/textarea/contenteditable).
- `<meta name="theme-color">`: `#fcfaf9` (light) / `#141010` (dark) theo `media`.

## 2. Token màu (OKLCH)

| Token | Hex gốc | OKLCH |
|---|---|---|
| `--brand-red` | `#ED3C47` | `oklch(0.627 0.212 22.8)` |
| `--brand-orange` | `#F26A1B` | `oklch(0.682 0.186 44.8)` |
| `--brand-gradient-from` | `#D6303C` | `oklch(0.576 0.201 22.9)` |
| `--brand-gradient-to` | `#CC4A0E` | `oklch(0.581 0.176 40.0)` |
| nền sáng | `#fcfaf9` | `oklch(0.986 0.003 48.7)` |
| nền tối | `#141010` | `oklch(0.178 0.007 17.8)` |

Xám ấm: mọi token trung tính dùng hue `30`, chroma `0.004-0.012`. Ví dụ khởi điểm cho `globals.css`:

```css
:root {
  --background: oklch(0.986 0.003 48.7);
  --foreground: oklch(0.2 0.01 30);
  --card: oklch(1 0 0);
  --muted: oklch(0.96 0.005 30);
  --muted-foreground: oklch(0.52 0.012 30);
  --border: oklch(0.92 0.006 30);
  --input: oklch(0.92 0.006 30);
  --ring: oklch(0.627 0.212 22.8 / 0.5);
  --primary: oklch(0.576 0.201 22.9);          /* nền đặc khi không dùng gradient */
  --primary-foreground: oklch(0.99 0 0);
  --brand-gradient: linear-gradient(135deg, oklch(0.576 0.201 22.9), oklch(0.581 0.176 40.0));
  --success: oklch(0.62 0.15 162);   /* emerald */
  --warning: oklch(0.75 0.16 75);    /* amber */
  --destructive: oklch(0.6 0.21 15); /* rose */
  --radius: 1rem;
}
.dark {
  --background: oklch(0.178 0.007 17.8);
  --foreground: oklch(0.96 0.005 30);
  --card: oklch(0.21 0.008 30);
  --muted: oklch(0.25 0.008 30);
  --muted-foreground: oklch(0.7 0.01 30);
  --border: oklch(0.3 0.008 30 / 0.8);
  --input: oklch(0.3 0.008 30);
}
```

Quy tắc:
- **Không đặt chữ trắng trên `--brand-red` thuần** (tương phản không đạt). Nền đỏ thuần chỉ dùng cho chấm/điểm nhấn nhỏ, viền, biểu đồ.
- Nút chính: variant `brand` = `background: var(--brand-gradient)`, chữ trắng, hover tăng sáng nhẹ, focus ring brand.
- Trạng thái: thành công emerald · cảnh báo amber · nguy hiểm rose. Không dùng đỏ thương hiệu cho lỗi.

## 3. Glass

```css
.glass {
  background: color-mix(in oklch, var(--background) 62%, transparent);
  backdrop-filter: blur(18px) saturate(1.8);
  border: 1px solid color-mix(in oklch, white 40%, transparent); /* dark: white 8% */
  box-shadow: 0 1px 2px oklch(0 0 0 / 0.04), 0 8px 24px oklch(0 0 0 / 0.06);
}
[data-reduce-transparency="true"] .glass { background: var(--card); backdrop-filter: none; }
@supports not (backdrop-filter: blur(1px)) { .glass { background: var(--card); } }
```

- Dùng cho: sidebar, topbar, popover, dropdown, dialog, thẻ KPI.
- Card đặc cho: bảng, form, JSON viewer, timeline, trình soạn mẫu email.
- Không lồng glass trong glass (popover mở từ sidebar vẫn ổn vì là lớp riêng, không lồng DOM-visual).
- Cài đặt người dùng "Giảm trong suốt" (lưu localStorage + tôn trọng `prefers-reduced-transparency`).

## 4. Bo góc

| Thành phần | Class |
|---|---|
| Button, Select trigger, Badge, Tabs list/trigger | `rounded-4xl` |
| Input, Textarea | `rounded-xl h-10` (textarea min-h) |
| Card | `rounded-2xl` |
| Dialog desktop | `rounded-4xl` |
| Sheet/Drawer mobile | `rounded-t-3xl` |

## 5. Bố cục

- `SidebarProvider` shadcn, `variant="floating"`, `collapsible="icon"`, `--sidebar-width: 16.5rem`. Chân sidebar: menu người dùng (avatar, tên, theme, giảm trong suốt, đăng xuất).
- Topbar (glass, sticky): `SidebarTrigger` · Breadcrumb · Ticker thông báo (cuộn ngang, thông báo hệ thống từ admin) · nút "Hướng dẫn" (mở panel phải) · ⌘K (`CommandDialog`) · toggle theme.
- Nội dung không `max-w`; padding `p-4 md:p-6`.
- Panel "Hướng dẫn": sheet bên phải trên desktop, nội dung theo route (markdown quản lý trong admin).

| Viewport | Hành vi |
|---|---|
| ≥ 1280px | Sidebar mở |
| 768-1279px | Sidebar thu về icon |
| < 768px | Ẩn sidebar; bottom tab 4 mục + "Menu" (mở sheet chứa toàn bộ nav) |
| < 640px | `ResponsiveDialog` render Drawer (bottom sheet) |

Bottom tab ứng viên: Trang chủ · Tạo CV · CV của tôi · Hồ sơ · Menu. Admin: Tổng quan · Ứng viên · Chiến dịch · AI · Menu.

## 6. Quy tắc trang

- `PageHeader`: tiêu đề, 1 câu mô tả, đúng 1 nút chính (variant brand). Hành động phụ trong dropdown "Thêm ▾".
- Trạng thái: skeleton (khớp hình dạng nội dung) · empty state (icon, 1 câu, nút hành động) · lỗi tiếng Việt có hướng xử lý · toast `sonner` · `AlertDialog` cho xoá/huỷ · `ReauthDialog` (Google re-auth hoặc mã 2FA) cho: xoá ứng viên, xuất dữ liệu hàng loạt, sửa API key, gửi chiến dịch, đổi quyền admin.
- Văn phong: xưng "bạn"; câu ngắn; nút bắt đầu bằng động từ ("Tạo CV", "Gửi chiến dịch", "Xoá ứng viên"); "-" thay gạch dài; phân cách " · ".
- Định dạng qua `src/lib/format.ts`: `Intl.NumberFormat("vi-VN")`, tiền `VND` (`1.250.000 ₫`), ngày `dd/MM/yyyy`, giờ `HH:mm`, múi giờ `Asia/Ho_Chi_Minh`, thời gian tương đối "3 phút trước".

## 7. Thông báo lỗi mẫu

| Tình huống | Thông điệp |
|---|---|
| Mất mạng | "Không kết nối được máy chủ. Bạn kiểm tra mạng rồi thử lại nhé." |
| AI lỗi hết provider | "Hệ thống tạo CV đang bận. Bạn thử lại sau ít phút - hồ sơ của bạn vẫn được lưu." |
| Không có quyền | "Bạn không có quyền thực hiện thao tác này." |
| Validate | Nói rõ trường và cách sửa: "Số điện thoại cần 10 chữ số, bắt đầu bằng 0." |
