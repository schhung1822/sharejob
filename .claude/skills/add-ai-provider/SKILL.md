---
name: add-ai-provider
description: Thêm hoặc sửa adapter nhà cung cấp AI (OpenAI-compatible như DeepSeek, OpenAI, 9router, OpenRouter; Anthropic Claude; hoặc giao thức mới) và cơ chế failover chính/backup. Dùng khi người dùng muốn hỗ trợ nhà cung cấp AI mới hoặc chỉnh router.
---

# Thêm nhà cung cấp AI

Đọc `docs/ai-pipeline.md` trước.

## Trường hợp 1 - provider dùng API tương thích OpenAI (DeepSeek, OpenAI, 9router, OpenRouter, Groq...)
Không cần code. Hướng dẫn người dùng vào **Admin › AI › Nhà cung cấp › Thêm**: chọn loại `openai_compatible`, nhập `baseUrl` (VD `https://api.deepseek.com/v1`), API key, model, timeout, vai trò (chính/backup) và thứ tự ưu tiên. Bấm "Kiểm tra kết nối".

## Trường hợp 2 - giao thức mới
1. Tạo `src/server/ai/providers/<type>.ts` implement:
   ```ts
   export interface AiProviderAdapter {
     type: string;
     complete(input: AiSafeInput, opts: CallOptions): Promise<AiRawResult>; // trả text JSON + usage
     healthCheck(cfg: ProviderConfig): Promise<{ ok: boolean; latencyMs: number; error?: string }>;
   }
   ```
2. Tham số đầu vào **chỉ** là `AiSafeInput`. Không import gì từ `server/profile`, `lib/crypto` (hook sẽ chặn).
3. Chuẩn hoá lỗi thành `AiError` với `kind`: `timeout | rate_limit | server | auth | bad_output | content_filter`. Router dựa vào `kind` để quyết định failover (`auth` → tắt provider + cảnh báo admin; `rate_limit|server|timeout|bad_output` → chuyển backup).
4. Đăng ký trong `src/server/ai/providers/index.ts` và thêm `type` vào enum Prisma + Zod schema form admin.
5. Bật JSON mode / structured output nếu provider hỗ trợ; luôn parse lại bằng Zod.
6. Ghi usage (tokens in/out) để tính chi phí theo bảng giá cấu hình trong admin.
7. Test: unit test adapter với HTTP mock (thành công, 429, 500, timeout, JSON hỏng) và test router failover chuỗi primary → backup1 → backup2.
8. Gọi agent `pii-guardian`.

Với Claude (Anthropic): dùng SDK `@anthropic-ai/sdk`; model, max_tokens lấy từ cấu hình admin, không hard-code. Tra skill `claude-api` nếu cần thông số model mới nhất. Adapter hiện gọi thẳng `/v1/messages` bằng `fetch` (không dùng SDK); quy tắc `temperature`, sàn `max_tokens` cho model luôn suy luận và chế độ `diagnostic` của "Kiểm tra kết nối" nằm ở CLAUDE.md mục 5.
