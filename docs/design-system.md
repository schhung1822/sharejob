# Design system - sharejob.vn

Áp dụng cho **giao diện web** (ứng viên + admin). Không áp dụng cho nội dung CV in ra (xem `new-cv-template` skill).

## 1. Nền tảng

- shadcn/ui, style `radix-maia`, `baseColor: neutral`, `menuAccent: subtle`, Tailwind CSS v4 (`@theme inline`).
- Icon: **chỉ Hugeicons** (`@hugeicons/react` + `@hugeicons/core-free-icons`), `strokeWidth={2}`, size mặc định 16/20. Không dùng lucide (hook chặn). Khi thêm component shadcn sinh ra import lucide → thay bằng Hugeicons tương đương.
- Font: Inter (`subsets: ["latin", "vietnamese"]`) cho mọi chữ; Geist Mono cho mã, ID, API key đã che, số kỹ thuật (token, latency). Bật `font-variant-numeric: tabular-nums` trong bảng số.
- Theme: `next-themes`, `defaultTheme="light"` (mặc định sáng kể cả khi máy ở chế độ tối), phím `d` đổi sáng/tối (bỏ qua khi đang gõ trong input/textarea/contenteditable).
- `<meta name="theme-color">`: `#f5f6f8`.

## 2. Token màu (OKLCH)

Thương hiệu sharejob.vn: **xanh lá** là màu chính, **xanh dương** là màu nhấn, **nền màu ghi**, thẻ trắng. Nguồn sự thật là `src/app/globals.css`; bảng dưới chỉ để tra nhanh.

| Token | Hex gần đúng | OKLCH | Dùng cho |
|---|---|---|---|
| `--primary` | `#007C40` | `oklch(0.51 0.14 155)` | nút đặc, link, trạng thái đang chọn (chữ trắng đạt 5.3:1) |
| `--brand-green` | `#00A159` | `oklch(0.62 0.16 155)` | chấm, điểm nhấn nhỏ, thanh tiến trình - không đặt chữ trắng lên |
| `--brand-blue` | `#1C6FD2` | `oklch(0.55 0.17 256)` | nhấn phụ: "job" trong logo, huy hiệu "Nổi bật", viền tỉnh đang chọn |
| `--brand-from` → `--brand-to` | `#007C40` → `#0A60BE` | `oklch(0.51 0.14 155)` → `oklch(0.5 0.165 256)` | gradient nút chính (`bg-brand-gradient`), chữ trắng đạt ≥ 4.9:1 trên toàn dải |
| `--ring` | - | `oklch(0.6 0.17 256)` | vòng focus (xanh dương để thấy rõ trên nút xanh lá) |
| nền sáng `--background` | `#F5F6F8` | `oklch(0.972 0.003 250)` | nền trang màu ghi sáng |
| nền tối `--background` | `#111417` | `oklch(0.19 0.008 255)` | |

Xám lạnh: mọi token trung tính dùng hue `250-255`, chroma `0.004-0.015`.

Bản tối: `--primary` sáng lên (`oklch(0.72 0.17 155)`) và `--primary-foreground` là chữ tối - component phải dùng `text-primary-foreground`, không viết cứng `text-white` trên `bg-primary`. Gradient nút chính giữ nguyên hai đầu màu nên vẫn dùng chữ trắng. Chữ gradient (tiêu đề lớn, `text-brand-gradient`) dùng `--brand-text-from/to`, bản tối là sắc sáng hơn.

Quy tắc:
- **Không đặt chữ trắng trên `--brand-green` thuần** (tương phản không đạt). Chữ trắng chỉ đặt trên `--primary` hoặc gradient.
- Nút chính: variant `brand` = `bg-brand-gradient`, chữ trắng, bóng `shadow-brand`, hover tăng sáng nhẹ, focus ring `--ring`.
- Trạng thái: thành công emerald · cảnh báo amber · nguy hiểm rose. Xanh lá thương hiệu và xanh "thành công" gần nhau: trạng thái luôn đi kèm icon + chữ, không chỉ dựa vào màu.
- Biểu đồ phân loại: `--chart-1..5` (xanh lá, xanh dương, hổ phách, tím, hồng) - đã kiểm tra tách biệt cho người mù màu ở cả hai chế độ; thêm màu thứ 6 thì gộp vào "Khác".

### Trang công khai

- Thanh đầu trang trải hết chiều rộng màn hình: `glass-bar` (kính, chỉ viền dưới), cao 64px, dính trên cùng; logo sát trái, nút đăng nhập sát phải. Dưới 400px chỉ hiện biểu tượng logo.
- Nội dung tối đa 1360px: class `max-w-page` (`--container-page: 85rem`), lề `px-3 md:px-4`.
- Trang chủ: dải `bg-brand-gradient` + `hero-glow` chứa tiêu đề và ô tìm việc (chữ trắng); bên dưới là cột ngành nghề (từ 1280px) và khối bản đồ, đè lên mép dưới của dải 80-96px.
- Một nút `brand` cho mỗi trang nội dung (ở trang chủ là "Tìm việc"); nút đăng nhập trên thanh đầu trang dùng `default`.

### Bản đồ đường phố (chế độ mặc định)

- Chấm việc làm `.job-dot`: 14px, viền 2px màu thẻ để tách khỏi nền và khỏi chấm chồng lên nhau; màu theo nhóm ngành `--chart-1..5` (tối đa 5 nhóm, luôn kèm chú giải dạng chip có số đếm - chip đồng thời là bộ lọc). Tin tuyển gấp: chấm 28px có ngọn lửa và quầng nhấp nháy (tắt khi người dùng chọn giảm chuyển động).
- Rê chuột vào chấm: tooltip tên việc, công ty, mức lương. Bấm chấm: viền `--brand-blue`, dòng tương ứng trong danh sách bên cạnh được làm nổi và cuộn vào tầm nhìn; rê/focus một dòng thì chấm tương ứng nổi lên.
- Nút + - tự vẽ theo design system (không dùng nút mặc định của Leaflet); nút "Mở bản đồ lớn" mở hộp thoại gần toàn màn hình với thao tác đầy đủ. Bản đồ trong trang không phóng to bằng con lăn và không kéo trên màn cảm ứng, để cuộn trang bình thường.
- Dòng ghi nguồn ảnh nền luôn hiện ở góc dưới phải. Giao diện tối dùng ảnh nền tối riêng; chưa cấu hình thì đảo màu ảnh nền sáng.

### Trang bản đồ việc làm (`/ban-do-viec-lam`, `JobMapExplorer`)

Bố cục kiểu ứng dụng, không có `PageHeader`: từ 1024px là 2 cột cao bằng màn hình trừ thanh đầu trang - cột trái 26.5rem (tiêu đề, ô tìm, bộ lọc, chuyển chế độ, danh sách kết quả cuộn riêng), cột phải là bản đồ. Dưới 1024px xếp dọc: bộ lọc (các ô phụ nằm sau nút "Thêm bộ lọc") → bản đồ cao 66svh → danh sách. Bản đồ đường phố ở trang này dùng chế độ thao tác đầy đủ (lăn chuột để thu phóng, kéo bằng một ngón tay) và có nút "Toàn màn hình", "Tuyển gấp" phủ ở góc dưới trái; thẻ việc đang chọn ở góc trên phải. Đổi bộ lọc thì danh sách mờ nhẹ trong lúc chờ, bản đồ không dựng lại. Vẫn giữ nguyên giới hạn khung nhìn của bản đồ đường phố và lựa chọn `map.askBeforeLoad`.

### Bản đồ cả nước

- Thang 1 sắc xanh lá `--map-1..5` (sáng: càng nhiều càng đậm; tối: càng nhiều càng sáng), `--map-0` xám cho tỉnh chưa có việc, `--map-sea` nền biển, `--map-stroke` viền tỉnh.
- Chia 5 lớp theo cấp số nhân, ngưỡng làm tròn về 1-2-5 (`computeMapBreaks`): việc làm dồn về vài đô thị nên chia đều sẽ khiến gần hết tỉnh cùng một màu.
- Chỉ gắn nhãn số cho vài điểm nóng không đè lên nhau; tooltip khi rê chuột; tỉnh đang chọn viền `--brand-blue`. Mọi con số trên bản đồ đều có trong danh sách xếp hạng bên cạnh (bàn phím và trình đọc màn hình dùng danh sách).
- Chú giải: góc phải trên từ 640px; dưới bản đồ trên màn hình hẹp để không che quần đảo Hoàng Sa, Trường Sa.

### Chuyển động (trang công khai)

Chuyển động chỉ để dẫn mắt, không mang thông tin: tắt hết thì trang vẫn đủ nội dung. Mọi hiệu ứng nằm trong `@media (prefers-reduced-motion: no-preference)` (khối cuối `globals.css`) hoặc kèm `motion-reduce:animate-none`; không thêm thư viện animation.

- **Mở trang**: phần đầu trang chủ hiện dần từ dưới lên, nối tiếp nhau bằng `delay-*` (hằng `ENTER` trong `home-top.tsx`: `animate-in fade-in slide-in-from-bottom-4`, 700ms, `fill-mode-backwards` để chạy xong không để lại transform trên phần tử). Tối đa 4 nấc, tổng thời gian chờ không quá 300ms.
- **Cuộn tới**: `.reveal` cho cả khối, `.reveal-grid` cho từng phần tử con của lưới. Gắn theo vị trí cuộn bằng `animation-timeline: view()` trong `@supports` - trình duyệt chưa hỗ trợ hoặc tắt JavaScript thì nội dung hiện bình thường, không bao giờ kẹt ở trạng thái ẩn. Không dùng JavaScript/IntersectionObserver để ẩn nội dung.
- **Rê chuột**: `.lift` nhấc thẻ 3px kèm bóng `--card-hover-shadow`; biểu tượng trong thẻ phóng nhẹ bằng `motion-safe:group-hover:scale-110`.
- **Nền dải gradient**: `.hero-glow` trôi chậm (16s, đổi chiều); khối chứa phải có `overflow-hidden`.
- **Chấm bản đồ**: bật lên lần lượt khi bản đồ hiện (`--pop` đặt cho từng chấm, tối đa 60 nấc x 12ms); dùng `animation-fill-mode: backwards` để không chặn `transform` lúc rê chuột/đang chọn.
- **Đổi trang/bộ lọc trong danh sách**: đổi `key` của lưới để lưới hiện lại bằng `animate-in fade-in` 500ms.
- **Dải logo chạy ngang** (`LogoMarquee`): chuyển động tự chạy quá 5 giây nên bắt buộc có nút tạm dừng; dừng khi rê chuột hoặc focus; bản lặp đặt `aria-hidden` + `tabIndex={-1}`; khi giảm chuyển động thì đứng yên, cuộn ngang được và ẩn bản lặp.
- Không cho chữ, số liệu hay nút chính nhấp nháy, trượt lặp lại. Không dùng chuyển động trong trang Admin và trang ứng viên ngoài các hiệu ứng có sẵn của shadcn.

### Ba khối số liệu và nội dung ở trang chủ

- **Thị trường việc làm hôm nay** (`MarketPanel`, nằm dưới "Việc làm mới đăng"): khối nền tối cố định ở cả giao diện sáng và tối (`bg-market`, chữ trắng, ô con nền `bg-white/[0.07]` - không dùng blur nên không phải kính chồng kính). Biểu đồ vẽ bằng SVG tự viết, không thêm thư viện: việc làm mới 7 ngày gần nhất là đường 2px + vùng tô nhạt + chấm r=4 có viền nền; nhu cầu theo ngành hoặc tỉnh/thành là thanh ngang 12px bo 4px ở đầu số liệu. Mỗi biểu đồ chỉ có một chuỗi số liệu nên chỉ một màu `--market-mark` (đã kiểm độ sáng và tương phản trên nền tối), không tô mỗi thanh một màu. Chỉ ghi số ở điểm cao nhất và ngày gần nhất; các ngày khác xem ở trục, khi rê chuột/dùng mũi tên trái phải, hoặc trong bảng ẩn cho trình đọc màn hình. Chữ trong biểu đồ luôn màu trắng, không lấy màu của vạch.
- **Cẩm nang việc làm** (`HomeHandbook`): một bài lớn bên trái, hai bài nằm ngang bên phải, nút "Xem tất cả bài viết". Dùng lại `ArticleCover` và `ArticleMeta`.
- **Con số ấn tượng** (`HomeNumbers`): dải nền tối `bg-market` (cùng nền với chân trang, chữ trắng, số dùng `text-market-gradient`) trải hết chiều rộng màn hình (đặt ngoài khung `max-w-page`, nội dung bên trong vẫn giữ `max-w-page`); bốn ô vát góc (`.num-tile`, vát bằng `clip-path`, viền là nền gradient lộ ra 1,5px) quây quanh ô logo hình thoi; số đếm dần một lần khi cuộn tới (`CountUp`, máy chủ luôn in sẵn giá trị thật). **Mọi con số phải đếm từ dữ liệu đang hiển thị** - không viết cứng, không dùng số ước lượng hay tỉ lệ hài lòng tự đặt. Mục "Vì sao chọn sharejob.vn?" chỉ nêu tính năng đang có và cam kết đã ghi trong chính sách.

### Chân trang công khai (`PublicFooter`)

Nền tối `bg-market` (cùng nền với khối thị trường), chữ trắng, link `text-white/75` đổi sang trắng + gạch chân khi rê chuột. Thứ tự: (1) lưới nhóm link 2 cột trên di động, 4 cột từ 1024px - giới thiệu và chính sách, dành cho ứng viên và dữ liệu của bạn, việc theo khu vực và hình thức, việc theo ngành và cấp bậc; khu vực và ngành lấy theo số việc đang tuyển; (2) thẻ thương hiệu: logo đặt trên ô `bg-logo-surface`, khẩu hiệu, liên hệ, hai nút hành động; (3) dải logo đối tác (`PARTNERS`); (4) thông tin pháp nhân và dòng bản quyền, kèm ghi chú nội dung có AI hỗ trợ. Thông tin pháp nhân và liên hệ lấy từ Admin › Cài đặt, **chỉ hiện mục đã điền thật** (`isFilled` bỏ các giá trị mặc định dạng `[Tên pháp nhân]`). Không đặt số điện thoại, giấy phép, huy hiệu, mạng xã hội hay ô đăng ký nhận tin khi chưa có dữ liệu và luồng xử lý thật.

### Logo công ty (`CompanyAvatar`)

Thứ tự ưu tiên: `logo` (ảnh do công ty/chủ dịch vụ cung cấp, đặt trên ô `bg-logo-surface`) → `mark` (logo tự thiết kế của công ty minh hoạ: hình vẽ Hugeicons trắng trên ô màu riêng, độ tương phản với trắng từ 3:1, khai báo trong `COMPANY_MARKS` của `sample.ts` và `company-mark.ts`) → ô chữ cái. Không dùng logo của doanh nghiệp thật cho tin tự sinh.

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
| Khối lớn của trang công khai (hero, khung tìm kiếm, khối đầu trang chi tiết, dải giới thiệu) | `rounded-3xl` |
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
