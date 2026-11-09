import { describe, expect, it } from "vitest";
import { errorFromStatus, providerErrorCode } from "./types";

describe("errorFromStatus - không lưu thân phản hồi lỗi", () => {
  it("chỉ giữ mã HTTP + mã lỗi nhà cung cấp", () => {
    const body = JSON.stringify({
      error: {
        code: "context_length_exceeded",
        type: "invalid_request_error",
        message: "Input: Nguyễn Văn A, 0912345678...",
      },
    });
    const e = errorFromStatus(400, body);
    expect(e.kind).toBe("bad_request");
    expect(e.message).toBe("Yêu cầu không hợp lệ (400 · context_length_exceeded)");
    expect(e.message).not.toContain("Nguyễn");
  });
  it("Anthropic / không phải JSON", () => {
    expect(
      providerErrorCode(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "x" } })),
    ).toBe("invalid_request_error");
    expect(errorFromStatus(401, "<html>trang lỗi chứa dữ liệu</html>").message).toBe("Lỗi xác thực (401)");
    expect(providerErrorCode(JSON.stringify({ error: { code: "có dấu cách và dữ liệu" } }))).toBeNull();
  });
});
