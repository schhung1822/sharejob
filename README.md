# AI-CV by noti.vn

Hệ thống giúp ứng viên tạo CV phù hợp với mô tả công việc (JD). AI chỉ phân tích JD - **không bao giờ nhận dữ liệu cá nhân của ứng viên** và **không bịa thông tin**. Có trang quản trị đầy đủ, gửi Email (SMTP / Gmail OAuth) và Zalo ZNS.

Tài liệu cho người phát triển: [`CLAUDE.md`](CLAUDE.md) · [`docs/architecture.md`](docs/architecture.md) · [`docs/ai-pipeline.md`](docs/ai-pipeline.md) · [`docs/design-system.md`](docs/design-system.md) · [`docs/legal/`](docs/legal/)

## Yêu cầu

- Node.js 22+, pnpm 10
- PostgreSQL 16, Redis 7
- Chromium (để xuất PDF) - có sẵn trong ảnh Docker; khi chạy máy thường: `pnpm exec playwright install chromium`

## Chạy trên máy phát triển

```bash
cp .env.example .env        # điền AUTH_SECRET, DATA_ENCRYPTION_KEY, DATA_HMAC_KEY (openssl rand -base64 32)
pnpm install
pnpm prisma migrate dev     # tạo bảng
pnpm db:seed                # danh mục, chính sách v1.0.0, prompt, mẫu CV, mẫu tin
pnpm dev                    # http://localhost:3000
pnpm worker                 # cửa sổ khác: xử lý hàng đợi (tạo CV, gửi tin, xoá dữ liệu)
```

Không có Google OAuth khi phát triển? Đặt `AUTH_DEV_LOGIN=true` để đăng nhập thử bằng email (tự tắt ở production). Không chạy worker? Đặt `QUEUE_INLINE=true`.

Email trong `ADMIN_BOOTSTRAP_EMAILS` trở thành **Chủ sở hữu** khi đăng nhập lần đầu.

## Triển khai lên VPS (Docker)

Yêu cầu: VPS Ubuntu 22.04+ hoặc Debian 12+, tối thiểu 2 vCPU · 4GB RAM (script tự tạo swap nếu RAM thấp), 20GB đĩa; một domain; GitHub username + **token classic** có quyền `repo`.

```bash
curl -fsSL -H "Authorization: token <GITHUB_TOKEN>" \
  https://raw.githubusercontent.com/gdtnoti/AI-CV-v2/main/deploy/install.sh -o install.sh
sudo bash install.sh
```

Script hỏi lần lượt: GitHub username + token (lưu vào `.env` để cập nhật sau này), thư mục cài (mặc định `/opt/ai-cv`), **cách dùng domain**, email chủ sở hữu, Google OAuth. Sau đó tự sinh khoá bí mật, build, tạo cơ sở dữ liệu và chạy.

| Lựa chọn | Khi nào dùng | Cần chuẩn bị |
|---|---|---|
| **1. Cloudflare Tunnel** | Domain ở Cloudflare, không muốn mở cổng nào trên VPS | Zero Trust › Networks › Tunnels › tạo tunnel (Docker) → token; Public Hostname: domain → `HTTP` · `web:3000` |
| **2. Cloudflare proxy + Origin Certificate** | Domain ở Cloudflare, trỏ bản ghi A về IP VPS (đám mây cam) | SSL/TLS › Origin Server › Create Certificate (PEM) - dán cert và key khi script hỏi; đặt SSL/TLS mode **Full (strict)** |
| **3. Trỏ thẳng IP VPS** | Domain ở bất kỳ nhà cung cấp nào | Bản ghi A → IP VPS (nếu dùng Cloudflare thì để đám mây xám); cổng 80/443 mở; SSL Let's Encrypt tự động |

Chạy lại script bất cứ lúc nào để đổi domain/chế độ - **khoá mã hoá dữ liệu trong `.env` được giữ nguyên**.

> **Sao lưu `/opt/ai-cv/.env`** ra nơi an toàn. Mất `DATA_ENCRYPTION_KEY`/`DATA_HMAC_KEY` là mất toàn bộ dữ liệu ứng viên đã mã hoá.

### Cập nhật phiên bản

- **Từ web:** Admin › **Cập nhật hệ thống** (chỉ Chủ sở hữu, cần 2FA) → *Kiểm tra cập nhật* → xem danh sách thay đổi → *Cập nhật ngay*.
- **Bằng SSH:** `sudo bash /opt/ai-cv/deploy/update.sh`

Quy trình (`deploy/update.sh`, chạy trong container `updater` riêng - web không có quyền Docker):
sao lưu DB vào `backups/` (giữ 10 bản) → lấy mã mới bằng token trong `.env` → build bản mới trong khi bản cũ vẫn chạy → `prisma migrate deploy` + seed → chuyển bản (gián đoạn 10-30 giây) → kiểm tra `/api/health` → lỗi ở bất kỳ bước nào thì **tự quay về bản cũ**.

### Vận hành

```bash
cd /opt/ai-cv
docker compose ps                         # trạng thái
docker compose logs -f web worker         # log
docker compose exec -T postgres pg_dump -U postgres -d ai_cv | gzip > backups/db-$(date +%F).sql.gz   # sao lưu tay
gunzip -c backups/<file>.sql.gz | docker compose exec -T postgres psql -U postgres -d ai_cv              # khôi phục
```

Đổi token GitHub: sửa `GITHUB_TOKEN` trong `.env` rồi `docker compose up -d`.

## Cấu hình sau khi cài

Đăng nhập bằng email chủ sở hữu → **Quản trị**:

1. **Tài khoản của tôi**: bật xác thực 2 bước (bắt buộc cho thao tác nhạy cảm).
2. **Cài đặt**: thông tin pháp nhân (hiển thị trong chính sách và chân thư), khung giờ gửi tin, thời hạn lưu trữ.
3. **Chính sách**: rà soát bản nháp Điều khoản/Bảo mật cùng luật sư, tạo phiên bản và công bố.
4. **Nhà cung cấp AI**: thêm nhà cung cấp chính (VD DeepSeek) và các backup (Claude, OpenAI, 9router...), bấm **Kiểm tra**.
5. **Kênh gửi**: thêm SMTP hoặc kết nối Gmail OAuth; thêm Zalo OA và đồng bộ template ZNS.
6. **Danh mục**: lĩnh vực, trường học, kỹ năng.

### Google OAuth

- Đăng nhập ứng viên: tạo OAuth Client (Web) với redirect `{APP_URL}/api/auth/callback/google`, scope `openid email profile`.
- Gửi email qua Gmail: trong Admin › Kênh gửi › Gmail OAuth, nhập Client ID/Secret (có thể dùng client riêng), redirect `{APP_URL}/api/messaging/gmail/callback`, scope `gmail.send`. Với tài khoản ngoài tổ chức Google Workspace, ứng dụng OAuth cần được Google xác minh.

### Zalo ZNS

Tạo ứng dụng tại developers.zalo.me, liên kết Official Account, lấy App ID, Secret Key và refresh token. Template ZNS phải được Zalo duyệt trước khi dùng. Webhook trạng thái: `{APP_URL}/api/zalo/webhook`.

## Lệnh

| Lệnh                                       | Mô tả                                   |
| ------------------------------------------ | --------------------------------------- |
| `pnpm dev`                                 | Chạy web ở chế độ phát triển            |
| `pnpm worker`                              | Chạy worker BullMQ                      |
| `pnpm lint && pnpm typecheck && pnpm test` | Kiểm tra bắt buộc trước khi commit      |
| `pnpm test:e2e`                            | Kiểm thử đầu-cuối (Playwright)          |
| `pnpm db:seed`                             | Seed dữ liệu ban đầu (chạy lại an toàn) |

## Pháp lý

Bản nháp chính sách trong `docs/legal/` được soạn theo Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15, Nghị định 356/2025/NĐ-CP, Luật Trí tuệ nhân tạo 134/2025/QH15, Nghị định 91/2020/NĐ-CP và các luật liên quan. **Cần luật sư rà soát trước khi công bố.**
