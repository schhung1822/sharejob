import { describe, expect, it } from "vitest";
import { splitChangeSummary } from "@/lib/change-summary";

describe("splitChangeSummary - tóm tắt thay đổi hiện khi đồng ý lại", () => {
  it("tách theo câu nối 'Còn lại như bản', đoạn đầu là thay đổi mới nhất", () => {
    expect(
      splitChangeSummary(
        "Bản 1.8.0 thêm mục 4d. Còn lại như bản 1.7.0: Bản 1.7.0 thêm 4b.11. Còn lại như bản 1.6.0: X.",
      ),
    ).toEqual([
      { version: null, text: "Bản 1.8.0 thêm mục 4d." },
      { version: "1.7.0", text: "Bản 1.7.0 thêm 4b.11." },
      { version: "1.6.0", text: "X." },
    ]);
  });

  it("tóm tắt do quản trị viên viết một đoạn thì giữ nguyên; rỗng thì không có đoạn nào", () => {
    expect(splitChangeSummary("Đổi email liên hệ.")).toEqual([{ version: null, text: "Đổi email liên hệ." }]);
    expect(splitChangeSummary(null)).toEqual([]);
    expect(splitChangeSummary("  ")).toEqual([]);
  });
});
