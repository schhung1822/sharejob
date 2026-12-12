/**
 * Bài viết cẩm nang xin việc - BỘ KHỞI ĐẦU đặt trong code. Hai việc duy nhất của file này:
 * 1. Nguồn nạp lần đầu vào bảng HandbookCategory / HandbookArticle (`prisma/seed/handbook.ts`, chỉ chạy khi hai bảng
 *    còn trống, không bao giờ ghi đè bài Admin đã sửa).
 * 2. Dữ liệu dự phòng của chế độ xem giao diện khi chưa cấu hình cơ sở dữ liệu (./index.ts).
 * Đã có cơ sở dữ liệu thì bài thật nằm trong DB và soạn ở Admin › Cẩm nang - sửa file này KHÔNG đổi bài đang hiển thị.
 * Quy ước nội dung: lời khuyên thực hành, không nêu số liệu thống kê hay trích dẫn không có nguồn;
 * mỗi mục lớn mở bằng "## " để tạo mục lục. Bài soạn có AI hỗ trợ đặt aiAssisted = true (trang sẽ ghi nhãn).
 */
import type { HandbookArticle, HandbookCategory } from "@/lib/handbook";

export const HANDBOOK_CATEGORIES = {
  cv: { slug: "viet-cv", name: "Viết CV" },
  interview: { slug: "phong-van", name: "Phỏng vấn" },
  search: { slug: "tim-viec", name: "Tìm việc" },
  salary: { slug: "luong-dai-ngo", name: "Lương và đãi ngộ" },
} as const satisfies Record<string, HandbookCategory>;

const C = HANDBOOK_CATEGORIES;
const PUBLISHED = "2026-12-02";

/** Thứ tự trong mảng là thứ tự hiển thị (bài đầu tiên là bài nổi bật). */
export const HANDBOOK_ARTICLES: HandbookArticle[] = [
  {
    slug: "viet-cv-khop-mo-ta-cong-viec",
    title: "Viết CV khớp mô tả công việc: đọc JD thế nào, sửa CV ra sao",
    excerpt:
      "Một CV gửi cho mọi vị trí hiếm khi nổi bật. Cách làm hiệu quả hơn là đọc kỹ mô tả công việc rồi sắp xếp lại kinh nghiệm thật của bạn theo đúng điều nhà tuyển dụng cần.",
    category: C.cv,
    publishedAt: PUBLISHED,
    tags: ["CV", "JD", "Ứng tuyển"],
    cover: { icon: "cv", tone: 0, image: "/handbook/ban-viet.webp" },
    aiAssisted: true,
    body: `Nhà tuyển dụng đọc CV để trả lời một câu hỏi: người này có làm được việc mình đang cần không. Mô tả công việc (JD) chính là danh sách những điều họ cần. CV của bạn càng trả lời thẳng vào danh sách đó thì càng dễ được gọi phỏng vấn.

## Đọc JD để tìm tiêu chí quan trọng nhất

Đừng đọc JD như một đoạn văn. Hãy tách nó thành từng tiêu chí rồi đánh dấu mức độ:

- **Bắt buộc**: thường nằm ở phần yêu cầu, đi kèm các từ như "bắt buộc", "tối thiểu", "thành thạo".
- **Ưu tiên**: các cụm "là lợi thế", "ưu tiên", "biết thêm".
- **Nhiệm vụ chính**: 3-4 gạch đầu dòng đầu tiên của phần mô tả công việc thường là việc bạn sẽ làm hằng ngày.

Tiêu chí nào được nhắc lại nhiều lần trong JD thì đó là điều họ quan tâm nhất.

## Đối chiếu từng tiêu chí với kinh nghiệm của bạn

Với mỗi tiêu chí, tìm một việc bạn đã thật sự làm để chứng minh. Viết theo dạng: bạn làm gì, bằng công cụ gì, kết quả ra sao. Nếu có con số thật thì dùng, không có thì mô tả phạm vi công việc.

Tiêu chí nào bạn chưa có, đừng lấp bằng câu chữ chung chung. Một CV trung thực với 70% tiêu chí được chứng minh rõ ràng thuyết phục hơn một CV "đủ 100%" nhưng không có dẫn chứng.

## Sắp xếp lại thay vì viết thêm

Khớp JD không có nghĩa là bịa thêm. Phần lớn công việc là sắp xếp:

- Đưa kinh nghiệm liên quan nhất lên đầu, kể cả khi nó không phải việc gần đây nhất.
- Trong mỗi vị trí, đặt gạch đầu dòng sát với JD lên trước.
- Rút gọn hoặc bỏ những phần không liên quan tới vị trí đang ứng tuyển.
- Dùng đúng cách gọi trong JD cho cùng một kỹ năng (ví dụ JD ghi "Google Ads" thì đừng ghi "quảng cáo tìm kiếm").

## Những điều không nên làm

- Chép nguyên văn JD vào CV.
- Liệt kê kỹ năng bạn chưa từng dùng trong công việc.
- Gửi cùng một bản CV cho mọi vị trí rồi chỉ đổi tên công ty.

Nếu bạn dùng công cụ tạo CV theo JD của sharejob.vn, hệ thống làm đúng các bước trên: phân tích JD, rồi chọn và sắp xếp kinh nghiệm thật trong hồ sơ của bạn. Bạn vẫn nên tự đọc lại toàn bộ trước khi nộp.`,
  },
  {
    slug: "cv-qua-vong-loc-tu-dong-ats",
    title: "CV qua vòng lọc tự động (ATS): trình bày sao cho máy đọc được",
    excerpt:
      "Nhiều công ty dùng phần mềm để nhận và lọc hồ sơ trước khi người tuyển dụng đọc. Vài nguyên tắc trình bày đơn giản giúp CV của bạn không bị đọc sai.",
    category: C.cv,
    publishedAt: PUBLISHED,
    tags: ["CV", "ATS"],
    cover: { icon: "ats", tone: 1, image: "/handbook/giay-to.webp" },
    aiAssisted: true,
    body: `ATS (Applicant Tracking System) là phần mềm quản lý hồ sơ ứng tuyển. Nó tách nội dung CV thành các trường như kinh nghiệm, học vấn, kỹ năng để người tuyển dụng tìm kiếm và sắp xếp. CV đẹp nhưng máy đọc sai thì thông tin của bạn có thể không hiện ra khi họ tìm.

## Trình bày để máy đọc đúng

- Dùng bố cục một cột cho phần nội dung chính. Bố cục nhiều cột dễ khiến các dòng bị đọc lẫn vào nhau.
- Đặt tiêu đề mục quen thuộc: Kinh nghiệm làm việc, Học vấn, Kỹ năng.
- Không đặt thông tin quan trọng trong ảnh, biểu đồ hay thanh đánh giá kỹ năng - máy không đọc được chữ trong hình.
- Ghi thời gian theo một kiểu thống nhất, ví dụ 03/2023 - 08/2025.

## Dùng từ khoá đúng cách

Từ khoá là các kỹ năng, công cụ, chức danh xuất hiện trong mô tả công việc. Hãy dùng đúng cách viết của JD và đặt từ khoá trong ngữ cảnh: ở gạch đầu dòng mô tả việc bạn đã làm, không chỉ trong một danh sách kỹ năng dài.

Nhồi từ khoá không giúp ích. Sau vòng lọc vẫn có người đọc CV, và một CV lặp từ vô nghĩa sẽ bị loại ở bước đó.

## Chọn định dạng file

PDF xuất trực tiếp từ trình soạn thảo (chữ chọn và sao chép được) là lựa chọn an toàn. Tránh PDF dạng ảnh quét. Nếu tin tuyển dụng yêu cầu định dạng cụ thể thì làm theo yêu cầu đó.

## Kiểm tra trước khi nộp

Một cách thử nhanh: mở file PDF, chọn toàn bộ, sao chép rồi dán vào một trình soạn văn bản thuần. Nếu nội dung dán ra đúng thứ tự và đủ chữ, khả năng cao phần mềm cũng đọc được như vậy.`,
  },
  {
    slug: "chuan-bi-phong-van-trong-ba-buoi",
    title: "Chuẩn bị phỏng vấn trong ba buổi tối",
    excerpt:
      "Không cần học thuộc câu trả lời. Ba buổi chuẩn bị có trọng tâm - hiểu vị trí, chuẩn bị câu chuyện, tập nói - đủ để bạn bước vào phòng phỏng vấn một cách chủ động.",
    category: C.interview,
    publishedAt: PUBLISHED,
    tags: ["Phỏng vấn", "Chuẩn bị"],
    cover: { icon: "interview", tone: 2, image: "/handbook/ban-lam-viec.webp" },
    aiAssisted: true,
    body: `Phỏng vấn là cuộc trao đổi để hai bên xem có hợp nhau không. Chuẩn bị tốt không phải để diễn, mà để bạn nói rõ được điều mình đã làm và hỏi được điều mình cần biết.

## Buổi 1: hiểu công ty và vị trí

- Đọc lại mô tả công việc, gạch ra 3-4 nhiệm vụ chính.
- Xem website, sản phẩm và các kênh chính thức của công ty để hiểu họ bán gì, cho ai.
- Ghi lại những điều bạn chưa rõ. Đó sẽ là câu hỏi của bạn ở cuối buổi phỏng vấn.

## Buổi 2: chuẩn bị câu chuyện của bạn

Với mỗi nhiệm vụ chính trong JD, chuẩn bị một ví dụ thật theo khung STAR:

- **Tình huống**: bối cảnh ngắn gọn.
- **Nhiệm vụ**: bạn chịu trách nhiệm phần nào.
- **Hành động**: bạn đã làm gì, vì sao chọn cách đó.
- **Kết quả**: điều gì thay đổi, bạn học được gì.

Chuẩn bị thêm một ví dụ về lần bạn làm chưa tốt và cách bạn sửa. Nhà tuyển dụng thường hỏi về điều này.

## Buổi 3: tập nói thành tiếng

Viết ra giấy chưa đủ. Hãy nói thành tiếng phần giới thiệu bản thân trong khoảng một đến hai phút và từng ví dụ đã chuẩn bị. Ghi âm lại nếu được: bạn sẽ nghe ra chỗ mình nói vòng vo.

Kiểm tra trước đường đi hoặc đường truyền, thiết bị nếu phỏng vấn trực tuyến.

## Trong buổi phỏng vấn

- Nghe hết câu hỏi rồi mới trả lời. Chưa rõ thì hỏi lại.
- Trả lời vào ví dụ cụ thể thay vì nhận định chung về bản thân.
- Cuối buổi, hỏi những điều bạn đã ghi ở buổi 1: công việc hằng ngày, cách đánh giá kết quả, người bạn sẽ làm việc cùng.`,
  },
  {
    slug: "tra-loi-ve-diem-yeu-va-khoang-trong",
    title: "Trả lời câu hỏi về điểm yếu và khoảng trống trong CV",
    excerpt:
      "Hai câu hỏi khiến nhiều ứng viên lúng túng nhất. Câu trả lời tốt không che giấu, mà cho thấy bạn hiểu mình và đã làm gì với điều đó.",
    category: C.interview,
    publishedAt: PUBLISHED,
    tags: ["Phỏng vấn", "Câu hỏi khó"],
    cover: { icon: "question", tone: 3, image: "/handbook/ban-viet.webp" },
    aiAssisted: true,
    body: `Người phỏng vấn hỏi về điểm yếu không phải để bắt lỗi. Họ muốn biết bạn có tự nhìn nhận được mình không và phản ứng thế nào khi gặp giới hạn.

## Câu hỏi về điểm yếu

Tránh hai kiểu trả lời: nói một điểm mạnh giả làm điểm yếu ("em quá cầu toàn"), hoặc nêu một điểm yếu nghiêm trọng với chính vị trí đang ứng tuyển.

Một câu trả lời tốt có ba phần:

- Một điểm yếu thật, cụ thể, không phải yêu cầu cốt lõi của vị trí.
- Một ví dụ nó đã ảnh hưởng tới công việc như thế nào.
- Việc bạn đang làm để cải thiện và kết quả bước đầu.

## Khoảng trống trong CV

Khoảng thời gian không đi làm là chuyện bình thường. Điều gây nghi ngờ là né tránh. Hãy nói ngắn gọn, đúng sự thật, rồi chuyển sang điều bạn đã làm được trong thời gian đó và vì sao bây giờ bạn sẵn sàng quay lại.

Bạn không cần kể chi tiết chuyện riêng tư như sức khoẻ hay gia đình. Một câu khái quát là đủ.

## Chuyển việc nhiều lần

Nếu CV có nhiều lần chuyển việc ngắn, hãy chuẩn bị lý do cho từng lần và tìm điểm chung tích cực: bạn đã học được gì qua mỗi nơi, và điều gì khiến vị trí lần này khác.

## Nguyên tắc chung

Đừng nói xấu nơi làm cũ. Đừng học thuộc lòng câu trả lời. Nói thật, ngắn gọn, và luôn kết thúc bằng điều bạn đã làm hoặc đã học được.`,
  },
  {
    slug: "dam-phan-luong-chuan-bi-gi",
    title: "Đàm phán lương: chuẩn bị gì trước khi nói con số",
    excerpt:
      "Đàm phán lương không phải là mặc cả. Đó là cuộc trao đổi dựa trên thông tin: mặt bằng của vị trí, giá trị bạn mang lại và toàn bộ gói đãi ngộ.",
    category: C.salary,
    publishedAt: PUBLISHED,
    tags: ["Lương", "Đàm phán"],
    cover: { icon: "salary", tone: 4, image: "/handbook/giay-to.webp" },
    aiAssisted: true,
    body: `Nhiều người ngại nói về lương nên nhận con số đầu tiên được đề nghị. Chuẩn bị trước giúp cuộc trao đổi này nhẹ nhàng hơn cho cả hai bên.

## Biết khoảng lương của vị trí

Trước buổi phỏng vấn, hãy xem mức lương công bố trên các tin tuyển dụng cùng vị trí, cùng cấp bậc và cùng khu vực. Hỏi thêm người quen trong ngành nếu có. Mục tiêu là có một khoảng hợp lý, không phải một con số duy nhất.

Mức lương cho cùng một vị trí có thể khác nhau giữa các tỉnh, thành, vì vậy hãy so sánh đúng nơi bạn sẽ làm việc.

## Tính cả gói đãi ngộ

Lương tháng chỉ là một phần. Hãy hỏi rõ:

- Lương ghi trên hợp đồng là trước hay sau thuế, bảo hiểm.
- Lương tháng 13, thưởng và điều kiện nhận thưởng.
- Mức lương đóng bảo hiểm xã hội.
- Ngày phép, chế độ làm việc từ xa, phụ cấp.
- Thời gian thử việc và mức lương thử việc.

## Cách nói con số

Khi được hỏi mức lương mong muốn, hãy nêu một khoảng dựa trên tìm hiểu của bạn và nói rõ nó dựa trên điều gì: phạm vi công việc, kinh nghiệm phù hợp. Nếu chưa đủ thông tin về công việc, bạn có thể đề nghị trao đổi về lương sau khi hai bên hiểu rõ hơn về vị trí.

## Khi đề nghị thấp hơn mong muốn

Đừng trả lời ngay. Cảm ơn, xin thời gian suy nghĩ, rồi quay lại với một đề xuất cụ thể: mức lương, hoặc một điều khoản khác như thời điểm xét tăng lương, ngày làm việc từ xa. Mọi thoả thuận cuối cùng nên được ghi trong thư mời nhận việc hoặc hợp đồng.`,
  },
  {
    slug: "tim-viec-theo-khu-vuc",
    title: "Tìm việc theo khu vực: chọn nơi làm việc trước hay chọn việc trước",
    excerpt:
      "Nơi làm việc ảnh hưởng tới chi phí sống, thời gian đi lại và cả số lượng cơ hội. Cân nhắc yếu tố địa lý sớm giúp bạn thu hẹp danh sách tin cần xem.",
    category: C.search,
    publishedAt: PUBLISHED,
    tags: ["Tìm việc", "Khu vực", "Làm từ xa"],
    cover: { icon: "map", tone: 5, image: "/handbook/ban-lam-viec.webp" },
    aiAssisted: true,
    body: `Nhiều người bắt đầu tìm việc bằng chức danh rồi mới xem địa điểm. Cách ngược lại đôi khi hiệu quả hơn: xác định những nơi bạn có thể sống và làm việc, rồi xem ở đó đang tuyển gì.

## Vì sao nên cân nhắc địa điểm sớm

- Cùng một mức lương, chi phí sống ở mỗi nơi khác nhau nên phần còn lại cũng khác.
- Thời gian đi lại hằng ngày ảnh hưởng trực tiếp tới sức khoẻ và thời gian cho gia đình.
- Mỗi khu vực mạnh về những ngành khác nhau, nên số cơ hội cho nghề của bạn không đồng đều.

## Dùng bản đồ việc làm

Trên trang chủ sharejob.vn, bản đồ cho bạn xem việc làm theo từng tỉnh, thành. Chế độ "Cả nước" cho biết nơi nào đang có nhiều tin, còn chế độ "Theo khu vực" hiện vị trí các việc làm trong một đô thị. Bạn có thể lọc theo nhóm ngành để xem riêng lĩnh vực của mình.

## Làm việc từ xa

Làm từ xa mở rộng lựa chọn nhưng không hợp với mọi người và mọi vị trí. Trước khi nhận, hãy hỏi rõ: có buổi nào bắt buộc lên văn phòng, công ty hỗ trợ thiết bị ra sao, kết quả công việc được đánh giá thế nào.

## Trước khi chuyển nơi sống vì công việc

- Tính chi phí thuê nhà, đi lại, sinh hoạt ở nơi mới so với mức lương được đề nghị.
- Tìm hiểu khu vực quanh nơi làm việc.
- Hỏi công ty có hỗ trợ chuyển nơi ở hay không.
- Cân nhắc phương án thử việc trước khi chuyển hẳn.`,
  },
  {
    slug: "sinh-vien-moi-ra-truong-viet-cv",
    title: "Mới ra trường: viết CV khi chưa có nhiều kinh nghiệm",
    excerpt:
      "Chưa đi làm chính thức không có nghĩa là không có gì để viết. Đồ án, thực tập, hoạt động và việc làm thêm đều là dữ liệu tốt nếu bạn mô tả đúng cách.",
    category: C.cv,
    publishedAt: PUBLISHED,
    tags: ["CV", "Sinh viên", "Thực tập"],
    cover: { icon: "graduate", tone: 6, image: "/handbook/ban-viet.webp" },
    aiAssisted: true,
    body: `Nhà tuyển dụng không kỳ vọng sinh viên mới ra trường có nhiều năm kinh nghiệm. Họ tìm dấu hiệu cho thấy bạn học nhanh, làm việc có trách nhiệm và đã từng hoàn thành một việc gì đó đến nơi đến chốn.

## Những gì được tính là kinh nghiệm

- Thực tập, kể cả ngắn hạn.
- Đồ án, khoá luận, dự án môn học có sản phẩm cụ thể.
- Việc làm thêm, cộng tác viên.
- Hoạt động câu lạc bộ, tình nguyện mà bạn giữ một vai trò rõ ràng.
- Dự án cá nhân: một trang web, một kênh nội dung, một bộ thiết kế.

## Mô tả theo việc đã làm, không theo chức danh

Thay vì "Thành viên ban truyền thông", hãy viết bạn đã làm gì: lên kế hoạch bài đăng cho sự kiện nào, phối hợp với bao nhiêu người, kết quả ra sao. Nếu có con số thật thì dùng; không có thì mô tả phạm vi công việc.

## Đặt học vấn ở đâu

Với người mới ra trường, học vấn có thể đặt gần đầu CV. Nêu ngành học, trường, thời gian, và các môn hoặc đồ án liên quan trực tiếp tới vị trí. Điểm trung bình chỉ nên ghi khi nó là điểm cộng hoặc tin tuyển dụng yêu cầu.

## Giữ CV trong một trang

Một trang là đủ cho hầu hết sinh viên mới ra trường. Bỏ những thông tin không giúp trả lời câu hỏi "người này có làm được việc không": sở thích chung chung, mục tiêu nghề nghiệp sáo rỗng, kỹ năng ai cũng có.

## Trung thực

Đừng nâng cấp vai trò của mình trong dự án nhóm. Trong buổi phỏng vấn, bạn sẽ được hỏi sâu vào chính những gì đã ghi. Phần nào bạn nói rõ ràng, có chi tiết, phần đó tạo niềm tin.`,
  },
];
