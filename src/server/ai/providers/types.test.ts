import { describe, expect, it } from "vitest";
import { errorFromStatus, providerErrorCode, providerErrorMessage } from "./types";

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

describe("errorFromStatus - chế độ chẩn đoán (chỉ Kiểm tra kết nối)", () => {
  const body = JSON.stringify({
    type: "error",
    error: { type: "invalid_request_error", message: "`temperature` is deprecated for this model." },
  });
  it("mặc định không kèm thông điệp của nhà cung cấp", () => {
    expect(errorFromStatus(400, body).message).toBe("Yêu cầu không hợp lệ (400 · invalid_request_error)");
  });
  it("detail: kèm thông điệp và gợi ý", () => {
    expect(errorFromStatus(400, body, { detail: true }).message).toBe(
      "Yêu cầu không hợp lệ (400 · invalid_request_error): `temperature` is deprecated for this model.",
    );
    const auth = errorFromStatus(
      401,
      JSON.stringify({ error: { type: "authentication_error", message: "invalid x-api-key" } }),
      {
        detail: true,
      },
    );
    expect(auth.kind).toBe("auth");
    expect(auth.message).toContain("invalid x-api-key");
    expect(auth.message).toContain("Kiểm tra lại API key");
    expect(errorFromStatus(404, "{}", { detail: true }).message).toContain("tên model và Base URL");
  });
  it("che khoá, gọn lại và cắt độ dài", () => {
    const m = providerErrorMessage(
      JSON.stringify({ error: { message: "Incorrect API key provided: sk-ant-api03-abcdefgh1234\n\nđã hết hạn" } }),
    );
    expect(m).toBe("Incorrect API key provided: [khoá] đã hết hạn");
    expect(providerErrorMessage(JSON.stringify({ error: { message: "x".repeat(900) } }))?.length).toBe(300);
    expect(providerErrorMessage("<html>không phải JSON</html>")).toBeNull();
    expect(providerErrorMessage(JSON.stringify({ error: { message: 5 } }))).toBeNull();
  });

  it.each([
    ["Invalid API Key gsk_8f3kd92jdKs02lsdf9sdkfj2ks", "Invalid API Key [khoá]"],
    ["bad key xai-Qw3rTy7uIoP9aSdFgHjKl1ZxCvBnM2", "bad key [khoá]"],
    ["key AIzaSyA1b2C3d4E5f6G7h8I9j0KlMnOpQrStUv invalid", "key [khoá] invalid"],
    ["Authorization: Bearer abc.def.ghi rejected", "Authorization: Bearer [khoá] rejected"],
    ["key pplx-abc12345def678 hết hạn", "key [khoá] hết hạn"],
  ])("che khoá dạng nhà cung cấp khác: %s", (message, expected) => {
    expect(providerErrorMessage(JSON.stringify({ error: { message } }))).toBe(expected);
  });

  it("che đúng khoá đang cấu hình dù nhà cung cấp lạ, không che nhầm chữ thường", () => {
    const secret = "mk_live_Zz9";
    const msg = providerErrorMessage(
      JSON.stringify({ error: { message: `Sai khoá ${secret} cho model claude-opus-5-5` } }),
      secret,
    );
    expect(msg).toBe("Sai khoá [khoá] cho model claude-opus-5-5");
    expect(
      providerErrorMessage(JSON.stringify({ error: { message: "model: claude-3-5-sonnet-20241022 not found" } })),
    ).toBe("model: claude-3-5-sonnet-20241022 not found");
    // khoá quá ngắn thì không dùng làm mẫu thay (tránh che lung tung)
    expect(providerErrorMessage(JSON.stringify({ error: { message: "abc abc" } }), "abc")).toBe("abc abc");
  });

  it("errorFromStatus truyền khoá vào bước che", () => {
    const body = JSON.stringify({
      error: { type: "authentication_error", message: "bad credential myProviderKey-777" },
    });
    const e = errorFromStatus(401, body, { detail: true, secret: "myProviderKey-777" });
    expect(e.message).toContain("bad credential [khoá]");
    expect(e.message).not.toContain("myProviderKey-777");
  });
});
