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

## Xem thử giao diện khi chưa có cơ sở dữ liệu (vd trên Vercel)

Không đặt biến `DATABASE_URL` thì ứng dụng chạy ở **chế độ xem giao diện**: các trang công khai (trang chủ, việc làm, bản đồ việc làm, cẩm nang, giới thiệu, tạo CV bằng AI) hiển thị bình thường với cài đặt mặc định, danh mục tỉnh/thành, ngành lấy từ bộ seed và các tin tuyển dụng trong `prisma/seed/iconnex-jobs.ts` (tin quá hạn tự ẩn). Không cần biến môi trường nào khác.

Ở chế độ này **không hoạt động**: đăng nhập, tạo CV, trang ứng viên (`/app`), trang quản trị (`/admin`), nội dung các trang chính sách, đo lường. Các trang đó chuyển về trang đăng nhập có lời giải thích. `/api/health` trả 503.

Lưu ý khi đưa lên Vercel:

- Ảnh nền bản đồ đường phố mặc định là Stadia Maps: tên miền `*.vercel.app` chưa đăng ký với họ thì nền không tải, chấm việc làm vẫn hiện. Đổi nhà cung cấp trong Admin › Cài đặt › Bản đồ cần có cơ sở dữ liệu.
- Muốn chạy đủ tính năng trên Vercel: thêm PostgreSQL, đặt các biến trong `.env.example`, chạy `pnpm db:migrate` và `pnpm db:seed`. Tạo CV, xuất PDF, gửi email/ZNS cần tiến trình worker + Redis nên vẫn phải chạy trên VPS.
- Đã có `DATABASE_URL` mà cơ sở dữ liệu trục trặc thì trang báo lỗi như bình thường, không tự chuyển sang chế độ này.

## Triển khai lên VPS (Docker)

Yêu cầu: VPS Ubuntu 22.04+ hoặc Debian 12+, tối thiểu 2 vCPU · 4GB RAM (script tự tạo swap nếu RAM thấp), 20GB đĩa; một domain; GitHub username + **token classic** có quyền `repo`.

### Cài từ máy bạn bằng một lệnh (khuyên dùng, kể cả khi VPS đang chạy dự án khác)

Không cần SSH vào rồi tải file bằng tay: `deploy/remote-install.sh` gửi bộ cài qua chính phiên SSH, chạy kiểm tra, rồi cài.

```bash
bash deploy/remote-install.sh deploy@IP_VPS           # PowerShell: .scriptsinstall-vps.cmd deploy@IP_VPS
bash deploy/remote-install.sh deploy@IP_VPS --dry-run  # chỉ kiểm tra bộ cài, không SSH
```

Chuẩn bị sẵn (script hỏi từng thứ ngay trên VPS, **không có bí mật nào đi qua dòng lệnh**):

1. GitHub username + **token classic** quyền `repo`.
2. **Domain** sẽ dùng. Trỏ domain **sau hoặc trong lúc** cài đều được: Cloudflare Tunnel thì thêm Public Hostname, trỏ thẳng thì bản ghi A → IP VPS.
3. Nếu chọn Cloudflare Tunnel: **token tunnel** (hoặc để trống nếu VPS đã có cloudflared và bạn thêm Public Hostname vào đó).
4. **Email Google** của chủ sở hữu (thành Admin đầu tiên).
5. Mật khẩu SSH và mật khẩu `sudo` của tài khoản trên VPS (không dùng root thì tài khoản phải có sudo: `usermod -aG sudo <tài khoản>`).

Trình tự trên VPS: xin `sudo` → **kiểm tra chỉ đọc** (`deploy/preflight.sh`: hệ điều hành, RAM, đĩa, Docker, ai đang giữ cổng 80/443, cloudflared, dự án đang chạy, kết nối GitHub) và in khuyến nghị nên chọn cách dùng domain nào → hỏi lại `Tiếp tục cài?` → `deploy/install.sh`. Trả lời `n` ở bước hỏi lại thì **chưa thay đổi gì**. Cài xong script in link đăng nhập Admin dùng một lần.

Với VPS **đang chạy dự án khác**: bộ cài không dừng, không sửa, không đổi cổng của chương trình đang chạy; web AI-CV chỉ nghe ở `127.0.0.1:<cổng trống từ 3100>`, các container mang tên `ai-cv-*`. Việc duy nhất chạm tới hệ thống chung là cài gói apt cần thiết, cài Docker nếu chưa có, tạo swap 4GB khi RAM dưới 3.5GB và (chỉ khi chọn cách 2/3 với Nginx/Caddy/Traefik/nginx-proxy có sẵn) thêm **một site riêng** cho domain mới, có sao lưu và tự khôi phục nếu cấu hình lỗi. Chọn cách 1 (Cloudflare Tunnel) thì không đụng tới proxy nào.

Rớt mạng giữa chừng: chạy lại đúng lệnh trên (an toàn, giữ nguyên khoá mã hoá và dữ liệu đã tạo; lớp build đã có sẽ được dùng lại). Từ lần sau cập nhật bằng `scripts/release.sh --deploy` hoặc `deploy/remote-update.sh` (mục *Phát hành và deploy bằng một lệnh*).

### Cài tay trên VPS và các cách dùng domain

```bash
curl -fsSL -H "Authorization: token <GITHUB_TOKEN>" \
  https://raw.githubusercontent.com/schhung1822/sharejob/main/deploy/install.sh -o install.sh
sudo bash install.sh
```

Script hỏi lần lượt: GitHub username + token (lưu vào `.env` để cập nhật sau này), thư mục cài (mặc định `/opt/ai-cv`), **cách dùng domain**, email chủ sở hữu. Sau đó tải **bản phát hành mới nhất** (tag semver ổn định; repo chưa có tag thì đầu nhánh), tự sinh khoá bí mật, build, tạo cơ sở dữ liệu và chạy.

| Lựa chọn | Khi nào dùng | Cần chuẩn bị |
|---|---|---|
| **1. Cloudflare Tunnel** | Domain ở Cloudflare. **Khuyên dùng khi VPS đã có dự án khác** (không cần cổng 80/443) | Zero Trust › Networks › Tunnels › tạo tunnel (Docker) → token; Public Hostname: domain → `HTTP` · `web:3000`. Đã có cloudflared cho dự án khác: thêm Public Hostname → `http://localhost:<WEB_PORT>` và bỏ trống token |
| **2. Cloudflare proxy + Origin Certificate** | Domain ở Cloudflare, bản ghi A → IP VPS (đám mây cam) | SSL/TLS › Origin Server › Create Certificate (PEM) - dán cert và key khi script hỏi; SSL/TLS mode **Full (strict)** |
| **3. Trỏ thẳng IP VPS** | Domain ở bất kỳ nhà cung cấp nào | Bản ghi A → IP VPS (Cloudflare thì để đám mây xám); SSL Let's Encrypt tự động |

**VPS đã có dự án khác dùng cổng 80/443** (VD n8n sau Nginx/Traefik): ở lựa chọn 2 và 3, script tự phát hiện chương trình đang giữ cổng và **thêm domain vào đó, không đụng tới dự án khác**:

| Proxy đang có | Script làm gì |
|---|---|
| Nginx cài trên máy | Tạo site riêng `ai-cv-<domain>.conf` (chuyển tới `127.0.0.1:<WEB_PORT>`, upload 10MB), SSL bằng Origin Certificate hoặc certbot. Lỗi thì tự gỡ, Nginx giữ nguyên |
| Caddy cài trên máy | Thêm khối `<domain>` vào `/etc/caddy/Caddyfile` (có đánh dấu, chạy lại không trùng), lỗi thì khôi phục bản cũ |
| Traefik trong Docker (bộ cài n8n chính thức) | Nối vào mạng Docker của Traefik + gắn label `Host(<domain>)`, tự đọc entrypoint và certresolver đang dùng |
| nginx-proxy trong Docker | Nối mạng + `VIRTUAL_HOST`/`LETSENCRYPT_HOST` |
| Caddy trong Docker (của dự án khác) | Bộ cài chỉ nối mạng. Chạy thêm trên VPS: `sudo bash deploy/caddy-domain.sh` - thêm một khối `<domain>` vào Caddyfile của Caddy đó (sao lưu, `caddy validate`, lỗi thì khôi phục; `--remove` để gỡ). Domain để bản ghi A, DNS only |
| Khác | In hướng dẫn: chuyển `<domain>` → `http://127.0.0.1:<WEB_PORT>` |

Web luôn mở thêm cổng `127.0.0.1:<WEB_PORT>` (mặc định 3100, chỉ trong máy) để các proxy/tunnel có sẵn chuyển vào.

**Với proxy trong Docker, chỉ container `ai-cv-link` vào mạng của proxy** (chuyển tiếp TCP sang web, tên DNS `ai-cv-web`); web thì không. Lý do: Docker gắn tên service làm tên DNS trên mọi mạng container tham gia, nên web mang tên `web` ở mạng của dự án khác. Proxy kia gọi `web:<cổng>` (rất phổ biến) thì DNS xoay vòng giữa hai container, domain của dự án đó thi thoảng hiện AI-CV. Đừng nối thẳng service tên chung chung (`web`, `app`, `db`...) vào mạng của dự án khác.

**Đăng nhập lần đầu:** cuối quá trình cài, script in **link đăng nhập dùng một lần** (15 phút) cho email chủ sở hữu - chưa cần Google. Sau đó vào **Admin › Đăng nhập Google** để nhập Client ID/Secret cho ứng viên đăng nhập. Tạo link mới bất cứ lúc nào: `cd /opt/ai-cv && docker compose exec web pnpm -s admin:login-link`.

**Đăng nhập quản trị bằng email + mật khẩu:** vào Admin › **Tài khoản của tôi** › *Mật khẩu đăng nhập* để đặt, sau đó đăng nhập tại `/dang-nhap/quan-tri` (kèm mã 2FA nếu đã bật; sai 5 lần khoá 15 phút). Đặt nhanh hoặc quên mật khẩu: `cd /opt/ai-cv && docker compose exec web pnpm -s admin:set-password [email]` - in ra mật khẩu ngẫu nhiên và mở khoá.

**Mở domain mà ra dự án khác (VD n8n)?** Chạy `sudo bash /opt/ai-cv/deploy/doctor.sh`: script kiểm tra web, proxy trên máy, DNS/Cloudflare, tìm site Nginx cũ đang giữ domain (hỏi trước rồi gỡ, có sao lưu và tự khôi phục nếu lỗi), cấp SSL nếu còn thiếu, chỉ chỗ cần sửa trong Cloudflare Tunnel hoặc label Traefik. Domain của dự án kia thi thoảng hiện AI-CV: doctor.sh phát hiện web AI-CV đang mang tên DNS `web` trên mạng Docker của dự án đó và chuyển cấu hình sang `ai-cv-link` (hỏi trước, có sao lưu, lỗi thì khôi phục).

Chạy lại script bất cứ lúc nào để đổi domain/chế độ - **khoá mã hoá dữ liệu trong `.env` được giữ nguyên**.

> **Sao lưu `/opt/ai-cv/.env`** ra nơi an toàn. Mất `DATA_ENCRYPTION_KEY`/`DATA_HMAC_KEY` là mất toàn bộ dữ liệu ứng viên đã mã hoá.

### Cập nhật phiên bản

Máy chủ production **cập nhật theo git tag** (bản phát hành), không theo từng commit trên nhánh.

- **Từ web:** Admin › **Cập nhật hệ thống** (chỉ Chủ sở hữu, cần 2FA) → *Kiểm tra cập nhật* → xem phiên bản đang chạy, tag mới nhất và danh sách thay đổi → *Cập nhật lên vX.Y.Z*. Mục *Chọn phiên bản khác* cho cài một tag bất kỳ - chọn tag **cũ hơn** để quay lại bản trước. Tiến độ (bước x/7) và nhật ký hiện trực tiếp trên trang.
- **Bằng SSH:** `sudo bash /opt/ai-cv/deploy/update.sh` (tag semver mới nhất, bỏ qua pre-release; repo chưa có tag nào thì lấy đầu nhánh `GITHUB_BRANCH`; không bao giờ tự hạ phiên bản nếu bản đang chạy mới hơn) hoặc `sudo bash /opt/ai-cv/deploy/update.sh v1.2.3` (đúng tag đó - tag cũ hơn = quay lại).

Quy trình (`deploy/update.sh`, chạy trong container `updater` riêng - web không có quyền Docker):
lấy tag từ GitHub bằng token trong `.env` → sao lưu DB vào `backups/` (giữ 10 bản) → build bản mới trong khi bản cũ vẫn chạy → `prisma migrate deploy` + seed → chuyển bản (gián đoạn 10-30 giây) → kiểm tra `/api/health` → lỗi ở bất kỳ bước nào thì **tự quay về bản cũ**.

> **Quay lại tag cũ hơn không hoàn tác cấu trúc DB** (migration của bản mới vẫn giữ). Thường bản cũ vẫn chạy được vì migration chỉ thêm cột/bảng; nếu không, khôi phục bản sao lưu DB tạo ngay trước lần cập nhật đó (lệnh ở mục *Vận hành*).
>
> **Lần đầu chuyển sang cập nhật theo tag:** bộ cập nhật đang chạy trên máy chủ vẫn là bản cũ (chưa hiểu tag), nên lần cập nhật đầu tiên sẽ lấy đầu nhánh `GITHUB_BRANCH` như trước, rồi tự nâng cấp bộ cập nhật ở bước cuối. Từ lần sau mới chọn được tag và quay lại bản cũ. Trang Cập nhật hệ thống báo rõ khi gặp trường hợp này.

### Phát hành phiên bản (release)

Tag theo [semver](https://semver.org/lang/vi/) `vMAJOR.MINOR.PATCH`:

| Tăng | Khi nào | Ví dụ |
|---|---|---|
| PATCH | Sửa lỗi, không đổi tính năng/cấu trúc dữ liệu | `v1.4.0` → `v1.4.1` |
| MINOR | Thêm tính năng, migration chỉ thêm (tương thích ngược) | `v1.4.1` → `v1.5.0` |
| MAJOR | Thay đổi phá vỡ: xoá/đổi tên cột, bỏ tính năng, cần thao tác tay khi nâng cấp | `v1.5.0` → `v2.0.0` |

```bash
git checkout main && git pull
pnpm lint && pnpm typecheck && pnpm test     # phải xanh
git tag -a v1.5.0 -m "v1.5.0 - mô tả ngắn các thay đổi chính"
git push sharejob v1.5.0
```

- Chỉ gắn tag trên commit đã merge vào nhánh chính và đã kiểm thử. Đã đẩy tag lên thì **không gắn lại** cho commit khác - sai thì phát hành tag mới (VD `v1.5.1`).
- Tag pre-release (`v2.0.0-rc.1`) **không** hiện trên trang cập nhật và không được chọn tự động; cài thử bằng SSH: `sudo bash deploy/update.sh v2.0.0-rc.1`.
- Tuỳ chọn: tạo GitHub Release cho tag - phần ghi chú phát hành hiện trên trang Cập nhật hệ thống.
- Phiên bản đang chạy (tag + commit + thời điểm build) được ghi vào ảnh Docker qua `GIT_TAG`/`GIT_SHA`/`BUILD_TIME`.

#### Phát hành và deploy bằng một lệnh

Trên máy bạn, sau khi đã commit hết. **Windows:** trong PowerShell đừng gõ `bash ...` (đó là WSL, thường chưa cài bản Linux nên báo `execvpe(/bin/bash) failed`); dùng `.\scripts\release.cmd ...` (tự tìm Git Bash) hoặc mở Git Bash rồi gõ `bash scripts/release.sh ...`. Với `deploy/remote-update.sh` trên Windows: `& "C:\Program Files\Git\bin\bash.exe" deploy/remote-update.sh root@IP_VPS`.

```bash
bash scripts/release.sh --minor --deploy root@IP_VPS      # (PowerShell: .\scripts\release.cmd ...) kiểm thử → lên GitHub → gắn tag → cập nhật VPS
bash scripts/release.sh --dry-run                         # chỉ in việc sẽ làm, không đẩy gì
bash scripts/release.sh v1.2.0                            # đúng số phiên bản, chưa deploy
bash deploy/remote-update.sh root@IP_VPS                  # chỉ cập nhật VPS lên tag mới nhất (hoặc thêm v1.2.0)
```

`scripts/release.sh` làm tuần tự: cây làm việc phải sạch → `pnpm typecheck && lint && test` (bỏ bằng `--skip-checks`) → đẩy nhánh hiện tại → đưa vào `main` **chỉ bằng fast-forward** (không `--force`; `main` có commit mới hơn thì dừng để bạn merge trước) → gắn tag có chú thích → đẩy tag → nếu có `--deploy`, SSH vào VPS chạy `deploy/update.sh` (tự sao lưu DB, build khi bản cũ còn chạy, migrate, chuyển bản, tự quay lại nếu lỗi). Không đẩy tới remote nào ngoài `sharejob` (đổi bằng `RELEASE_REMOTE`), từ chối khi `docs/share-jobs-doc` bị git theo dõi, và không gắn lại tag đã tồn tại.

**Repo mà VPS cài từ đó phải là repo nhận tag.** Bộ cài và `release.sh` / `remote-update.sh` đều mặc định dùng repo `schhung1822/sharejob` (remote `sharejob`: `git remote add sharejob https://github.com/schhung1822/sharejob.git` nếu máy chưa có). Dùng repo khác thì đặt `RELEASE_REMOTE` (và `DEPLOY_REMOTE` nếu muốn kiểm tra tag ở remote khác).

Đặt sẵn để khỏi gõ lại (trong `~/.bashrc` hoặc trước lệnh): `DEPLOY_HOST=root@IP_VPS`, `DEPLOY_URL=https://ten-mien` (tự kiểm tra `/api/health` sau khi cập nhật), `DEPLOY_DIR` (mặc định `/opt/ai-cv`), `DEPLOY_SSH_PORT` (mặc định 22). Cần SSH được vào VPS; dùng khoá SSH để khỏi nhập mật khẩu; tài khoản không phải root cần có `sudo`.

**VPS mới (chưa cài):** chạy `bash deploy/remote-install.sh user@IP_VPS` một lần (mục *Cài từ máy bạn bằng một lệnh*; nó cài đúng tag ổn định mới nhất, nên phát hành tag trước rồi mới cài). Từ lần sau chỉ cần lệnh ở trên.

### Vận hành

```bash
cd /opt/ai-cv
docker compose ps                         # trạng thái
docker compose logs -f web worker         # log
docker compose exec -T postgres pg_dump -U postgres -d ai_cv | gzip > backups/db-$(date +%F).sql.gz   # sao lưu tay
gunzip -c backups/<file>.sql.gz | docker compose exec -T postgres psql -U postgres -d ai_cv              # khôi phục
```

Đổi token GitHub: sửa `GITHUB_TOKEN` trong `.env` rồi `docker compose up -d`.

Khôi phục DB sau khi quay lại bản cũ bị lỗi dữ liệu: `docker compose stop web worker`, xoá và tạo lại DB (`docker compose exec -T postgres psql -U postgres -c 'DROP DATABASE ai_cv WITH (FORCE)' -c 'CREATE DATABASE ai_cv'`), chạy lệnh khôi phục ở trên với bản sao lưu tạo trước lần cập nhật, rồi `docker compose up -d`.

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
| `pnpm jobs:import [email]`                 | Nhập bộ tin tuyển dụng (không tạo trùng) |

## Pháp lý

Bản nháp chính sách trong `docs/legal/` được soạn theo Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15, Nghị định 356/2025/NĐ-CP, Luật Trí tuệ nhân tạo 134/2025/QH15, Nghị định 91/2020/NĐ-CP và các luật liên quan. **Cần luật sư rà soát trước khi công bố.**
