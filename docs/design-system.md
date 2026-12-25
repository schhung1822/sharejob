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

Chia ba khu theo người xem, khai báo ở `src/lib/audience.ts`: **Ứng viên** `/` · **Nhà tuyển dụng** `/nha-tuyen-dung` · **Cộng tác viên** `/cong-tac-vien`. Trang nội dung khác (việc làm, bản đồ, cẩm nang...) thuộc khu ứng viên.

- Thanh đầu trang (`PublicHeader`): thanh nổi `glass` bo `rounded-3xl`, cao 56px (64px từ 768px), cách mép 8-16px, dính trên cùng. Thứ tự: logo (dưới 400px chỉ biểu tượng) · nút chuyển khu (từ 1024px) · menu của khu (từ 1280px, hẹp hơn thì vào menu ☰) · Đăng nhập (từ 768px) · một nút `brand` riêng của khu. Dưới 1024px nút chuyển khu không còn hàng riêng: nằm trong menu ☰ cùng menu của khu và tài khoản, trên thanh chỉ còn logo, nút `brand` và ☰.
- Nút chuyển khu: `nav` tên "Bạn là", khu đang xem nền `--primary` và có `aria-current`. Chỉ có hai khu Ứng viên và Nhà tuyển dụng (`inSwitch` trong `audience.ts`); khu Cộng tác viên chỉ có trang riêng và link ở chân trang. Mục "Bản đồ việc làm" ở menu và chân trang ẩn tới khi Admin bật `map.showInNav`.
- Nội dung tối đa 1440px: class `max-w-page` (`--container-page: 90rem`), lề `px-3 md:px-4`.
- Trang bản đồ việc làm là ngoại lệ: từ 1024px tràn hết bề ngang và chiều cao màn hình, thanh đầu trang nổi kính ngay trên bản đồ, không chân trang. Trang nào cần ẩn chân trang thì đặt `data-hide-footer` ở phần tử gốc của trang.
- Khối dựng trang giới thiệu nằm ở `components/landing/`: `Section`, `SectionHeading` (nhãn `Eyebrow` + h2), `Steps`, `Faq` (`<details>`), `CtaBand`.
- Nền đầu trang: cả ba khu dùng `HeroTiles` (`landing/glass-tiles.tsx`, WebGL tự viết): gạch lớn trắng xám (bản tối: xám đen), vài ô có bóng xanh xám đổ từ một cạnh, ô gần con trỏ nhô lên; gạch to ở trên, tan vào nền trang ở dưới. Không pha màu thương hiệu vào nền, không bọc khối đầu trong khung. Lấy ý tưởng từ Spectral Tiles của React Bits Pro nhưng không dùng mã của họ (bản đó cần license trả phí). Khối kêu gọi cuối trang (`CtaBand`) dùng cùng nền gạch nhưng lật lại (gạch to sát chân trang, đứng yên), tràn hết bề ngang, nối thẳng xuống chân trang; chỉ đặt làm khối cuối trang. Logo ở chân trang là bản tô trắng (`Logo white`), không bọc khung.
- Tiêu đề lớn gồm hai vế, vế sau tô màu nhấn. Chữ tô gradient phải là phần tử inline (xuống dòng bằng `<br />`): đặt `display: block` thì nền chỉ phủ hết chiều cao dòng và cắt mất dấu nặng.
- Nút `brand`: trang giới thiệu dài được lặp nút của hành động chính ở thanh đầu trang, đầu trang và khối kêu gọi cuối trang; mọi nút khác dùng `outline`, `secondary` hoặc `ghost`. Trang trong ứng dụng và Admin vẫn đúng một nút `brand`.

### Bản đồ đường phố (chế độ mặc định)

- Chấm việc làm `.job-dot`: 14px, viền 2px màu thẻ để tách khỏi nền và khỏi chấm chồng lên nhau; màu theo nhóm ngành `--chart-1..5` (tối đa 5 nhóm, luôn kèm chú giải dạng chip có số đếm - chip đồng thời là bộ lọc). Tin tuyển gấp: chấm 28px có ngọn lửa và quầng nhấp nháy (tắt khi người dùng chọn giảm chuyển động).
- Rê chuột vào chấm: tooltip tên việc, công ty, mức lương. Bấm chấm: viền `--brand-blue`, dòng tương ứng trong danh sách bên cạnh được làm nổi và cuộn vào tầm nhìn; rê/focus một dòng thì chấm tương ứng nổi lên.
- Nút + - tự vẽ theo design system (không dùng nút mặc định của Leaflet).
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

- **Cuộn tới** (`components/animated-content.tsx`, gắn ở layout công khai): khối trượt lên 5rem, hiện dần, phóng từ 0,94 trong 0,9s (power3.out); thẻ vào cùng lúc cách nhau 120ms. Đánh dấu `.reveal` (cả khối), `.reveal-grid` (từng phần tử con), `data-from="left|right"` (trượt ngang, dùng cho cặp thẻ đối nhau), `data-no-reveal` (bỏ qua). Phần đã nằm trong màn hình lúc mở trang thì không chạy; không có JavaScript hoặc giảm chuyển động thì nội dung hiện bình thường. Không dùng cho trang Admin, trang ứng viên và văn bản chính sách.
- **Rê chuột**: `.lift` nhấc thẻ 3px kèm bóng `--card-hover-shadow`; biểu tượng trong thẻ phóng nhẹ bằng `motion-safe:group-hover:scale-110`.
- **Chấm bản đồ**: bật lên lần lượt khi bản đồ hiện (`--pop` đặt cho từng chấm, tối đa 60 nấc x 12ms); dùng `animation-fill-mode: backwards` để không chặn `transform` lúc rê chuột/đang chọn.
- **Đổi trang/bộ lọc trong danh sách**: đổi `key` của lưới để lưới hiện lại bằng `animate-in fade-in` 500ms.
- **Vào trang** (ba khu): `.rise` cho các dòng ở khối đầu, `.pop` cho từng dòng trong hình minh hoạ; thứ tự đặt bằng `order(i)` (`landing/effects.tsx`). Chỉ dùng cho phần nhìn thấy ngay, phía dưới dùng `.reveal`.
- **Nền khối đầu**: thuần trang trí, `aria-hidden`, nằm trong `HeroMotion` - khối này có một nút tạm dừng cho mọi chuyển động tự chạy bên trong. Nền mới phải đọc `useHeroPaused()`, tự đứng yên khi giảm chuyển động và khi ra khỏi màn hình.
- **Component React Bits** (`src/components/reactbits/`): mã chép về, không cài thư viện; giữ dòng bản quyền và `LICENSE.md`. Hạn chế sửa trong file chép, tuỳ biến ở component bọc ngoài.
- **Riêng ba khối đầu**: `.bob` (thẻ ứng viên bay). Tiêu đề không gạch chân trang trí (chủ dịch vụ bỏ 11/12/2026).
- **Thẻ và nút nổi bật**: `.glow-card` viền gradient khi rê chuột hoặc focus; `.shine` vệt sáng lướt qua nút khi rê chuột; `FloatingChip` là nhãn trang trí lơ lửng cạnh hình minh hoạ (`aria-hidden`, không đặt thông tin chỉ có ở đó).
- **Theo vị trí cuộn**: `.draw-x` vẽ đường nối giữa các bước, `.grow-up` dựng cột bậc hạng, `ScrollProgress` là vạch tiến độ đọc ở mép trên.
- **Đường nối dữ liệu**: `.flow-line` (nét đứt chạy) trong sơ đồ "AI được thấy / không bao giờ thấy".
- `.shine`, `.glow-card`, `.float-slow`, `.flow-line` viết ngoài `@layer` nên thắng utility của Tailwind: không gắn `.shine`/`.glow-card` lên phần tử `absolute`.
- Chuyển động tự chạy quá 5 giây mà mang nội dung (dải chạy ngang, băng chuyền) bắt buộc có nút tạm dừng.
- Không cho chữ, số liệu hay nút chính nhấp nháy, trượt lặp lại. Không dùng chuyển động trong trang Admin và trang ứng viên ngoài các hiệu ứng có sẵn của shadcn.

### Nội dung ba khu

- **Trang chủ** (`HomeView`): tiêu đề + ô tìm việc, bên phải (điện thoại: bên dưới) là thư mục hồ sơ mở ra các thẻ ứng viên (`CvFolderShowcase`: avatar tròn, tên, vị trí, kỹ năng, ba chỉ số, nút xem và nút lưu) → Việc làm đang tuyển (6 thẻ) → công ty đang tuyển (`CompanyShowcase`, đếm từ tin đang hiển thị) → ngành và khu vực → bốn bước tìm việc (`CandidateJourney`) → công cụ chuẩn bị hồ sơ (khối nền tối `CvCriteria` bấm xem từng tiêu chí chấm CV, bốn thẻ trắng) → AI được thấy gì (`PrivacyFlow`) → ba thẻ dẫn sang ba khu (`AudienceCards`, thẻ giữa nền tối) → cẩm nang (`HomeHandbook`) → hỏi đáp → khối kêu gọi. Không đặt bản đồ hay biểu đồ ở đây.
- **Doanh nghiệp**: tiêu đề ở giữa trên nền gạch, bốn thẻ ứng viên ngang nhỏ bay hai bên (`ApplicantBoard`, nền React Bits SpotlightCard: avatar tròn, vị trí, nơi làm · số năm, nhãn trạng thái tô màu; **không có điểm "khớp x/4 tiêu chí"** vì chưa có tính năng chấm mức khớp nào, đừng thêm lại khi chưa có tiêu chí thật); dưới 1280px thẻ xếp lưới dưới tiêu đề; không có nút lọc hay hiệu ứng làm sáng từng thẻ, kèm một dòng chú thích hình minh hoạ → dải 4 thông tin chính → tin hiện ở đâu (`WhereItShows`) → cách hoạt động → nên và không nên viết gì (`PostingGuide`) → hai cách tuyển (đang mở / sắp ra mắt) → ước tính phí (`FeeEstimator`, ghi "Mức dự kiến") và bảng phí → hỏi đáp → khối kêu gọi.
- **Cộng tác viên**: đầu trang ghi rõ "Sắp ra mắt", bên phải là `CommissionCalculator` (React Bits SpotlightCard, Counter, ElasticSlider: số tiền lăn trên khung ghi xanh có nhân vật 3D, chọn hạng dạng nút liền, thanh kéo co giãn, hai thẻ bay quanh như hai khu kia; ghi "Mức dự kiến" và "Hình minh hoạ") → ai hợp làm (`Personas`) → hai cách giới thiệu (`ReferralChannels`, `src/components/landing/referral-channels.tsx`: tiêu đề cỡ lớn, một tấm chia đôi theo đường chéo, nửa xanh lá Tuyển hộ `.channel-invite` và nửa xanh dương Chia sẻ link `.channel-share`, nhân vật 3D vươn ra khỏi mép trên, dải "Cả hai về chung một ví" đè mép dưới; số giờ, số ngày và % lấy từ Admin; hình là minh hoạ nên `aria-hidden`, mọi ý phải có ở phần chữ) → các bước → một ví dụ từ đầu đến cuối (`PlacementStory`) → bậc hạng (`RankLadder`) → ai lo việc gì (`Duties`) → quy tắc bảo vệ ứng viên → hỏi đáp → khối kêu gọi. Không có ô nào thu dữ liệu.
- **Mốc thu và chi** (`FeeSchedule`, chung cho Doanh nghiệp và Cộng tác viên): MỘT bảng, cột là mốc ngày (`scheduleDays`), mỗi gói hai hàng - doanh nghiệp trả (xanh lá) và cộng tác viên nhận (xanh dương) - ô có phần trăm và vạch tỉ lệ. Không tách lại thành thẻ theo gói.
- **Ảnh xem trước khi chia sẻ tin** (`/api/viec-lam/anh-chia-se/[slug]`, 1200x630): nền chuyển xanh lá → xanh dương, tên việc chữ trắng cỡ lớn, nhãn xanh bạc hà là mức lương (lương thoả thuận thì là nơi làm việc), logo công ty hoặc chữ cái đầu, nhân vật 3D theo nhóm ngành. Chỉ dùng chữ đã công khai trên tin.
- **Trang công ty** (`CompanyProfileView`, dùng chung cho trang công khai, bản xem trước và màn duyệt): khối đầu cao với ảnh bìa tràn khung và tên công ty cỡ lớn (chưa có ảnh bìa: nền `bg-market` với tên công ty khổng lồ chìm phía sau) → dải số liệu nhanh → giới thiệu + khung nơi làm việc → tường ảnh, ảnh đầu to nhất, bấm để xem lớn → văn hoá trên nền tối, giá trị cốt lõi chữ lớn xanh bạc hà → phúc lợi → các bước đánh số → việc đang tuyển. Phần nào doanh nghiệp để trống thì không hiện, không thay bằng chữ mẫu. Chữ trên ảnh luôn có lớp tối cao theo khối chữ.
- Hình minh hoạ giao diện vẽ bằng HTML/SVG (`cv-folder.tsx`, `applicant-board.tsx`), luôn có chú thích "Hình minh hoạ", dùng tên chung chung, không mượn thương hiệu thật, không ảnh người thật.
- **Mọi con số phải đếm từ dữ liệu đang hiển thị** hoặc lấy từ Admin › Cài đặt. Không đặt số liệu quảng bá, lời nhận xét hay logo khách hàng tự nghĩ ra.

### Trang đọc dài (bài cẩm nang và văn bản pháp lý)

Dùng chung `ArticleBody` (`src/components/article/article-body.tsx`: markdown an toàn, mỗi `## ` gắn id theo `extractToc`, bảng cuộn ngang trong khung), `ReadingProgress`, `ArticleToc` và `MobileToc` (`src/components/handbook/article-client.tsx`). Từ 1024px: nội dung `max-w-3xl` bên trái, cột phải 17,5rem dính (`sticky top-24`) chứa mục lục; dưới 1024px mục lục là khối thu gọn phía trên bài, bấm một mục thì đóng lại rồi cuộn tới mục đó.

**Bấm mục lục thì cuộn mượt** (`scrollToSection`): thời gian 0,4-0,9 giây theo quãng đường, tăng tốc rồi giảm tốc, dừng ngay khi người dùng cuộn tay/chạm/bấm phím, mục đích đến dừng cách đỉnh 96px (trùng `scroll-mt-24`), tiêu đề vừa tới nháy quầng sáng (`.toc-flash`), địa chỉ trang có neo (`pushState`), vạch nhấn của mục lục trượt êm sang mục mới; trong lúc cuộn, mục đang đọc không nhảy qua các mục trung gian. Chọn giảm chuyển động thì nhảy thẳng, không nháy. Chưa tải JavaScript thì là link neo thường.

Văn bản pháp lý (`LegalView`, `src/components/legal/legal-view.tsx`; trang `LegalPage` chỉ nạp dữ liệu): khối đầu có đường dẫn, tên văn bản, mô tả (`LEGAL_META`), nhãn phiên bản · hiệu lực · số mục · phút đọc; **không có khung "Có gì mới ở phiên bản ..."** (chủ dịch vụ yêu cầu bỏ 23/12/2026; `summary` chỉ còn hiện ở trang đồng ý lại và trong Admin › Chính sách); văn bản có từ hai phiên bản trở lên thì cột phải thêm lịch sử phiên bản; cuối trang có khung liên hệ và lưới "Các văn bản khác". Tiêu đề `# ...` và dòng "Phiên bản ..." ở đầu văn bản bị bỏ khỏi thân bài vì đã nằm ở khối đầu.

### Màn soạn bài cẩm nang (`/admin/cam-nang/[id]`)

- Vùng soạn trông như trang công khai: ảnh bìa, tiêu đề và tóm tắt gõ ngay tại chỗ, thân bài dùng chung `ARTICLE_PROSE`. Cài đặt (đăng bài, chủ đề, thẻ, đường dẫn, mục lục) ở cột phải từ 1024px, xuống dưới bài khi hẹp hơn.
- Thanh công cụ dính dưới thanh đầu trang; thanh liên kết, thanh bảng và thanh ảnh (chú thích, mô tả ảnh, thay, xoá) chỉ mở khi cần. Nút lưu thứ hai ở đáy (nền đặc, `data-bottom-bar`) chỉ hiện khi có thay đổi và nút lưu ở đầu trang đã trôi khỏi màn hình.
- Ảnh trong bài: bo góc như ảnh công khai, ảnh đứng và ảnh nhỏ đặt giữa, không phóng quá cỡ thật; đang chọn có viền `--primary`. Hộp chọn ảnh (`ImagePicker`) dùng chung cho ảnh trong bài và ảnh bìa: ô tải từ máy ở trên, thư viện ở dưới.

### Trang 404

`NotFoundView`: nền gạch đứng yên, tiêu đề, và thư mục Folder Float (React Bits) mở sẵn với các trang gợi ý trôi lơ lửng phía trên, kéo thả được, bấm hoặc Enter để chuyển trang. Màu thư mục xanh lá đậm của thương hiệu, thẻ trắng. Hai nút phụ: Về trang chủ, Xem việc làm.

### Chân trang công khai (`PublicFooter`)

Nền tối `bg-market`, chữ trắng, link `text-white/75` đổi sang trắng + gạch chân khi rê chuột. Thứ tự: (1) thương hiệu (logo trên ô `bg-logo-surface`, khẩu hiệu, liên hệ) cạnh bốn cột link: dành cho ứng viên, cho doanh nghiệp, cho cộng tác viên, về sharejob.vn - 2 cột trên di động, một hàng từ 1024px; (2) hàng link việc làm theo khu vực và theo ngành, lấy theo số việc đang tuyển; (3) dải logo đối tác (`PARTNERS`); (4) link chính sách, thông tin pháp nhân, bản quyền và ghi chú nội dung có AI hỗ trợ. Thông tin pháp nhân và liên hệ lấy từ Admin › Cài đặt, **chỉ hiện mục đã điền thật** (`isFilled` bỏ các giá trị mặc định dạng `[Tên pháp nhân]`). Không đặt số điện thoại, giấy phép, huy hiệu, mạng xã hội hay ô đăng ký nhận tin khi chưa có dữ liệu và luồng xử lý thật.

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
- Đầu sidebar (khu thành viên và khu quản trị): chỉ có logo "sharejob" bản không đuôi ".vn" (`<Logo short />`, `public/brand/sharejob-logo-short.png`), **không ghi tên khu bên dưới** (chủ dịch vụ yêu cầu 23/12/2026; tên khu đã có ở đường dẫn trên topbar). Trang công khai vẫn dùng logo "sharejob.vn".
- Mục menu đang chọn: nền dải màu của nút chính (`bg-brand-gradient`), chữ và số đếm trắng, bo `rounded-xl`. Menu cuộn bằng thanh cuộn mảnh chỉ hiện khi rê chuột (`scroll-slim scroll-slim-hover` trong `globals.css`).
- Topbar (glass, sticky): `SidebarTrigger` · Breadcrumb · Ticker thông báo (thông báo hệ thống từ admin) · ô "Tìm nhanh" kèm nhãn phím `Ctrl` `K` (máy Apple: `⌘` `K`), mở `CommandDialog` · nút "Hướng dẫn" (mở panel phải; chỉ còn biểu tượng dưới 1280px) · toggle theme.
- Topbar dưới 768px: một hàng cao 48px gồm biểu tượng logo · tên trang · nút tìm · hướng dẫn · sáng/tối. Ticker ẩn ở cỡ này vì nút chuông nổi (trung tâm thông báo) đã mang cùng thông báo.
- Bảng tìm nhanh: hộp bo `rounded-2xl` (không dùng `rounded-4xl` của dialog thường), dòng bo `rounded-xl`, chân bảng có gợi ý phím từ 640px.
- Nội dung không `max-w`; padding `p-4 md:p-6`. Ngoại lệ: trang chỉ có một form đọc từ trên xuống (khảo sát theo vai trò) đặt trong một cột `max-w-3xl` giữa trang, kèm `loading.tsx` cùng bề ngang để khung chờ không nhảy.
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
