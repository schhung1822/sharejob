---
name: compliance-check
description: Chạy rà soát tổng hợp trước khi merge/phát hành - quyền riêng tư (PII tới AI), pháp lý, UI và test. Dùng khi người dùng nói "kiểm tra trước khi merge", "audit", "release".
---

# Rà soát trước khi phát hành

1. Chạy `pnpm lint && pnpm typecheck && pnpm test`. Dừng và báo nếu đỏ.
2. Xác định phạm vi: `git diff --stat origin/main...HEAD` (hoặc theo yêu cầu).
3. Chạy song song (một message, nhiều Agent call):
   - `pii-guardian` - nếu diff chạm `src/server/ai`, `src/server/cv`, prompt, logger.
   - `legal-reviewer` - nếu chạm đăng ký, consent, messaging, xoá dữ liệu, `docs/legal`, trang chính sách.
   - `ui-reviewer` - nếu chạm `src/app` hoặc `src/components`.
4. Tổng hợp thành một báo cáo: Chặn phát hành / Nên sửa / Ghi chú. Không tự sửa trừ khi người dùng yêu cầu.
