#!/usr/bin/env bash
# =============================================================================
#  AI-CV by noti.vn - cài đặt lên VPS bằng Docker (Ubuntu 22.04+/Debian 12+)
#
#  Chạy:  curl -fsSL <link raw của file này> -o install.sh && sudo bash install.sh
#     hoặc trong thư mục mã nguồn:  sudo bash deploy/install.sh
#
#  Cách dùng domain:
#    1) Cloudflare Tunnel - không mở cổng nào trên VPS
#    2) Trỏ domain về IP VPS qua Cloudflare proxy (đám mây cam) + Cloudflare Origin Certificate
#    3) Trỏ domain thẳng về IP VPS - SSL Let's Encrypt tự động
#
#  GitHub username + token classic (quyền "repo") được lưu trong .env (chmod 600)
#  để Admin › Cập nhật hệ thống kiểm tra và cài phiên bản mới.
# =============================================================================
set -Eeuo pipefail

DEFAULT_REPO="gdtnoti/AI-CV-v2"
DEFAULT_BRANCH="main"
DEFAULT_DIR="/opt/ai-cv"

c_red=$'\e[31m'; c_grn=$'\e[32m'; c_ylw=$'\e[33m'; c_blu=$'\e[36m'; c_b=$'\e[1m'; c_0=$'\e[0m'
say()  { printf '%s\n' "$*"; }
ok()   { printf '%s✓%s %s\n' "$c_grn" "$c_0" "$*"; }
warn() { printf '%s!%s %s\n' "$c_ylw" "$c_0" "$*"; }
die()  { printf '%s✗ %s%s\n' "$c_red" "$*" "$c_0" >&2; exit 1; }
title(){ printf '\n%s%s== %s ==%s\n' "$c_b" "$c_blu" "$*" "$c_0"; }
trap 'die "Lỗi ở dòng $LINENO. Xem thông báo phía trên, sửa rồi chạy lại script (an toàn khi chạy lại)."' ERR

ask() { # ask "Câu hỏi" "mặc định" -> REPLY
  local q="$1" d="${2:-}" a
  if [[ -n "$d" ]]; then read -r -p "$q [$d]: " a </dev/tty; REPLY="${a:-$d}"; else
    while :; do read -r -p "$q: " a </dev/tty; [[ -n "$a" ]] && break; warn "Không được để trống."; done; REPLY="$a"; fi
}
ask_secret() { # không hiện ký tự khi gõ
  local q="$1" a
  while :; do read -r -s -p "$q: " a </dev/tty; echo; [[ -n "$a" ]] && break; warn "Không được để trống."; done
  REPLY="$a"
}
ask_yn() { # ask_yn "Câu hỏi" y|n
  local a; read -r -p "$1 [$( [[ $2 == y ]] && echo Y/n || echo y/N )]: " a </dev/tty; a="${a:-$2}"; [[ "$a" =~ ^[YyCc] ]]
}
read_block() { # đọc nhiều dòng tới khi gặp dòng chứa "$1"
  local end="$1" line out=""
  while IFS= read -r line </dev/tty; do out+="$line"$'\n'; [[ "$line" == *"$end"* ]] && break; done
  REPLY="$out"
}
rand() { openssl rand -base64 "$1" | tr -d '\n'; }
rand_hex() { openssl rand -hex "$1"; }

[[ $EUID -eq 0 ]] || die "Chạy bằng quyền root: sudo bash $0"
[[ -r /etc/os-release ]] && . /etc/os-release
command -v apt-get >/dev/null || die "Script hỗ trợ Ubuntu/Debian (apt). Hệ điều hành hiện tại: ${PRETTY_NAME:-không rõ}"

title "AI-CV by noti.vn - cài đặt"
say "Script sẽ: cài Docker (nếu chưa có), tải mã nguồn từ GitHub, tạo cấu hình, build và chạy hệ thống."

# ---------------------------------------------------------------- Gói hệ thống
title "1. Chuẩn bị máy chủ"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq ca-certificates curl git openssl jq >/dev/null
if ! command -v docker >/dev/null || ! docker compose version >/dev/null 2>&1; then
  say "Đang cài Docker..."
  curl -fsSL https://get.docker.com | sh >/dev/null
fi
systemctl enable --now docker >/dev/null 2>&1 || true
ok "Docker $(docker --version | awk '{print $3}' | tr -d ,) · $(docker compose version --short)"

mem_mb=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)
if (( mem_mb < 3500 )) && ! swapon --show | grep -q .; then
  warn "RAM ${mem_mb}MB - tạo swap 4GB để build không bị thiếu bộ nhớ"
  fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  ok "Đã tạo swap 4GB"
fi

# ---------------------------------------------------------------- GitHub
title "2. Kết nối GitHub"
say "Cần GitHub username và token classic có quyền ${c_b}repo${c_0} (GitHub › Settings › Developer settings › Personal access tokens › Tokens (classic))."
while :; do
  ask "GitHub username"; GH_USER="$REPLY"
  ask_secret "GitHub token classic (ghp_...)"; GH_TOKEN="$REPLY"
  ask "Repository (owner/tên)" "$DEFAULT_REPO"; GH_REPO="$REPLY"
  ask "Nhánh triển khai" "$DEFAULT_BRANCH"; GH_BRANCH="$REPLY"
  code=$(curl -s -o /dev/null -w '%{http_code}' -u "$GH_USER:$GH_TOKEN" "https://api.github.com/repos/$GH_REPO/branches/$GH_BRANCH" || true)
  case "$code" in
    200) ok "Token đọc được $GH_REPO (nhánh $GH_BRANCH)"; break ;;
    401) warn "Token không hợp lệ hoặc đã hết hạn." ;;
    404) warn "Không thấy repo/nhánh, hoặc token thiếu quyền repo." ;;
    *)   warn "GitHub trả mã $code. Kiểm tra mạng rồi nhập lại." ;;
  esac
done
AUTH_HEADER="Authorization: Basic $(printf '%s:%s' "$GH_USER" "$GH_TOKEN" | base64 | tr -d '\n')"

ask "Thư mục cài đặt" "$DEFAULT_DIR"; APP_DIR="$REPLY"
if [[ -d "$APP_DIR/.git" ]]; then
  ok "Đã có mã nguồn tại $APP_DIR - cập nhật lên bản mới nhất"
  git -C "$APP_DIR" remote set-url origin "https://github.com/$GH_REPO.git"
  git -C "$APP_DIR" -c "http.extraHeader=$AUTH_HEADER" fetch -q origin "$GH_BRANCH"
  git -C "$APP_DIR" checkout -q -B "$GH_BRANCH" "origin/$GH_BRANCH"
else
  mkdir -p "$(dirname "$APP_DIR")"
  git -c "http.extraHeader=$AUTH_HEADER" clone -q --branch "$GH_BRANCH" "https://github.com/$GH_REPO.git" "$APP_DIR"
  ok "Đã tải mã nguồn vào $APP_DIR"
fi
cd "$APP_DIR"
mkdir -p deploy/generated deploy/certs deploy/state backups

# ---------------------------------------------------------------- Domain
title "3. Domain và SSL"
say "Chọn cách dùng domain:"
say "  ${c_b}1${c_0}) Cloudflare Tunnel - không mở cổng nào trên VPS (khuyên dùng nếu domain ở Cloudflare)"
say "  ${c_b}2${c_0}) Trỏ domain về IP VPS qua Cloudflare proxy (đám mây cam) + Cloudflare Origin Certificate"
say "  ${c_b}3${c_0}) Trỏ domain thẳng về IP VPS - SSL Let's Encrypt tự động"
while :; do ask "Lựa chọn (1/2/3)" "1"; [[ "$REPLY" =~ ^[123]$ ]] && break; done
MODE="$REPLY"
ask "Domain (VD: cv.noti.vn)"; DOMAIN="${REPLY#http*://}"; DOMAIN="${DOMAIN%%/*}"
PUBLIC_IP=$(curl -fsS4 --max-time 5 https://api.ipify.org || echo "")

CF_TUNNEL_TOKEN=""; PROFILES=""; TRUST_CF="false"; DEPLOY_MODE=""
case "$MODE" in
  1)
    DEPLOY_MODE="cloudflare-tunnel"; PROFILES="tunnel"; TRUST_CF="true"
    say
    say "Tạo tunnel: Cloudflare Zero Trust › Networks › Tunnels › Create a tunnel › Cloudflared."
    say "Đặt tên, chọn môi trường Docker, sao chép ${c_b}token${c_0} (chuỗi dài sau --token)."
    say "Trong tab Public Hostname: Hostname = ${c_b}$DOMAIN${c_0}, Service = ${c_b}HTTP${c_0} · ${c_b}web:3000${c_0}"
    ask_secret "Cloudflare Tunnel token"; CF_TUNNEL_TOKEN="${REPLY##*--token }"
    ;;
  2)
    DEPLOY_MODE="cloudflare-origin"; PROFILES="proxy"; TRUST_CF="true"
    say
    say "Tạo chứng chỉ: Cloudflare › $DOMAIN › SSL/TLS › Origin Server › Create Certificate (PEM)."
    say "Đặt SSL/TLS mode = ${c_b}Full (strict)${c_0}. Bản ghi DNS A của $DOMAIN trỏ về ${c_b}${PUBLIC_IP:-IP VPS}${c_0}, bật đám mây cam."
    say "Dán ${c_b}Origin Certificate${c_0} (từ -----BEGIN CERTIFICATE----- đến -----END CERTIFICATE-----):"
    read_block "-----END CERTIFICATE-----"; CERT="$REPLY"
    say "Dán ${c_b}Private Key${c_0} (từ -----BEGIN PRIVATE KEY----- đến -----END PRIVATE KEY-----):"
    read_block "-----END PRIVATE KEY-----"; KEY="$REPLY"
    printf '%s' "$CERT" > deploy/certs/origin.pem
    printf '%s' "$KEY" > deploy/certs/origin.key
    chmod 600 deploy/certs/origin.key
    openssl x509 -in deploy/certs/origin.pem -noout >/dev/null 2>&1 || die "Chứng chỉ không hợp lệ. Chạy lại và dán đúng nội dung PEM."
    openssl pkey -in deploy/certs/origin.key -noout >/dev/null 2>&1 || die "Private key không hợp lệ."
    ok "Đã lưu Origin Certificate (hết hạn $(openssl x509 -in deploy/certs/origin.pem -noout -enddate | cut -d= -f2))"
    CF_V4=$(curl -fsS --max-time 10 https://www.cloudflare.com/ips-v4 | tr '\n' ' ' || true)
    CF_V6=$(curl -fsS --max-time 10 https://www.cloudflare.com/ips-v6 | tr '\n' ' ' || true)
    cat > deploy/generated/Caddyfile <<EOF
# Tạo bởi deploy/install.sh - Cloudflare proxy + Origin Certificate
{
	servers {
		trusted_proxies static ${CF_V4:-173.245.48.0/20} ${CF_V6}
		client_ip_headers CF-Connecting-IP X-Forwarded-For
	}
}

$DOMAIN {
	tls /etc/caddy/certs/origin.pem /etc/caddy/certs/origin.key
	encode zstd gzip
	header -Server
	reverse_proxy web:3000
}

http://$DOMAIN {
	redir https://{host}{uri} permanent
}
EOF
    ;;
  3)
    DEPLOY_MODE="direct"; PROFILES="proxy"; TRUST_CF="false"
    ask "Email nhận thông báo SSL (Let's Encrypt)" "admin@$DOMAIN"; LE_EMAIL="$REPLY"
    RESOLVED=$(getent ahostsv4 "$DOMAIN" | awk 'NR==1{print $1}' || true)
    if [[ -n "$PUBLIC_IP" && "$RESOLVED" != "$PUBLIC_IP" ]]; then
      warn "$DOMAIN đang trỏ về '${RESOLVED:-chưa có}', IP VPS là $PUBLIC_IP."
      warn "Tạo bản ghi DNS A: $DOMAIN → $PUBLIC_IP (nếu dùng Cloudflare thì để đám mây XÁM), đợi vài phút rồi tiếp tục."
      ask_yn "Tiếp tục cài đặt?" y || die "Đã dừng. Chạy lại script sau khi trỏ DNS."
    else
      ok "$DOMAIN đã trỏ về $PUBLIC_IP"
    fi
    cat > deploy/generated/Caddyfile <<EOF
# Tạo bởi deploy/install.sh - trỏ thẳng về VPS, SSL Let's Encrypt tự động
{
	email $LE_EMAIL
}

$DOMAIN {
	encode zstd gzip
	header -Server
	reverse_proxy web:3000
}
EOF
    ;;
esac
[[ -f deploy/generated/Caddyfile ]] || printf '# Không dùng (chế độ Cloudflare Tunnel)\n:80 {\n\trespond 404\n}\n' > deploy/generated/Caddyfile
if [[ "$PROFILES" == "proxy" ]] && command -v ufw >/dev/null && ufw status | grep -q active; then
  ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; ufw allow 443/udp >/dev/null; ok "Đã mở cổng 80/443 trên ufw"
fi

# ---------------------------------------------------------------- Cấu hình ứng dụng
title "4. Cấu hình ứng dụng"
KEEP_SECRETS=""
if [[ -f .env ]] && grep -q '^DATA_ENCRYPTION_KEY=.\+' .env; then
  warn "Đã có .env với khoá mã hoá dữ liệu. GIỮ NGUYÊN các khoá cũ (đổi khoá sẽ mất toàn bộ dữ liệu đã mã hoá)."
  KEEP_SECRETS=1
  cp .env "backups/env-$(date +%Y%m%d-%H%M%S).bak"; chmod 600 backups/env-*.bak
fi
old() { grep -E "^$1=" .env 2>/dev/null | tail -n1 | cut -d= -f2- || true; }

ask "Email Google của chủ sở hữu (được làm Admin khi đăng nhập lần đầu)" "$(old ADMIN_BOOTSTRAP_EMAILS)"; OWNER_EMAIL="$REPLY"
say "Google OAuth (đăng nhập): Google Cloud Console › APIs & Services › Credentials › OAuth client ID (Web)."
say "Authorized redirect URI: ${c_b}https://$DOMAIN/api/auth/callback/google${c_0}"
ask "Google Client ID" "$(old AUTH_GOOGLE_ID)"; G_ID="$REPLY"
if [[ -n "$(old AUTH_GOOGLE_SECRET)" ]] && ask_yn "Giữ Google Client Secret hiện có?" y; then G_SECRET="$(old AUTH_GOOGLE_SECRET)"; else
  ask_secret "Google Client Secret"; G_SECRET="$REPLY"; fi

if [[ -n "$KEEP_SECRETS" ]]; then
  AUTH_SECRET="$(old AUTH_SECRET)"; DEK="$(old DATA_ENCRYPTION_KEY)"; DEKV="$(old DATA_ENCRYPTION_KEY_VERSION)"
  HMAC="$(old DATA_HMAC_KEY)"; PGPASS="$(old POSTGRES_PASSWORD)"; UPD_TOKEN="$(old UPDATER_TOKEN)"
else
  AUTH_SECRET="$(rand 32)"; DEK="$(rand 32)"; DEKV=1; HMAC="$(rand 32)"; PGPASS="$(rand_hex 24)"; UPD_TOKEN=""
fi
[[ -n "$PGPASS" ]] || PGPASS="$(rand_hex 24)"
[[ ${#UPD_TOKEN} -ge 24 ]] || UPD_TOKEN="$(rand_hex 32)"

umask 077
cat > .env <<EOF
# ======================================================================
# AI-CV - cấu hình máy chủ. Tạo bởi deploy/install.sh lúc $(date '+%H:%M %d/%m/%Y').
# !!! SAO LƯU FILE NÀY. Mất DATA_ENCRYPTION_KEY / DATA_HMAC_KEY = mất dữ liệu ứng viên đã mã hoá.
# ======================================================================
APP_URL=https://$DOMAIN
AUTH_URL=https://$DOMAIN
AUTH_TRUST_HOST=true
AUTH_SECRET=$AUTH_SECRET
AUTH_GOOGLE_ID=$G_ID
AUTH_GOOGLE_SECRET=$G_SECRET
AUTH_DEV_LOGIN=false
ADMIN_BOOTSTRAP_EMAILS=$OWNER_EMAIL
TZ=Asia/Ho_Chi_Minh

# Cơ sở dữ liệu PostgreSQL + Redis (chạy trong Docker)
POSTGRES_PASSWORD=$PGPASS
QUEUE_INLINE=false
WORKER_CONCURRENCY=4

# Mã hoá dữ liệu cá nhân
DATA_ENCRYPTION_KEY=$DEK
DATA_ENCRYPTION_KEY_VERSION=${DEKV:-1}
DATA_HMAC_KEY=$HMAC

# Triển khai
APP_DIR=$APP_DIR
DEPLOY_MODE=$DEPLOY_MODE
DOMAIN=$DOMAIN
COMPOSE_PROFILES=$PROFILES
TRUST_CF_HEADERS=$TRUST_CF
CF_TUNNEL_TOKEN=$CF_TUNNEL_TOKEN

# Cập nhật từ Admin › Cập nhật hệ thống
GITHUB_USERNAME=$GH_USER
GITHUB_TOKEN=$GH_TOKEN
GITHUB_REPO=$GH_REPO
GITHUB_BRANCH=$GH_BRANCH
UPDATER_TOKEN=$UPD_TOKEN
EOF
chmod 600 .env
umask 022
ok "Đã ghi .env (chỉ root đọc được)"

# ---------------------------------------------------------------- Build & chạy
title "5. Build và khởi động (lần đầu mất 5-15 phút)"
export GIT_SHA BUILD_TIME
GIT_SHA="$(git rev-parse HEAD)"; BUILD_TIME="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
docker compose build
docker compose up -d postgres redis
say "Đang tạo cấu trúc cơ sở dữ liệu..."
docker compose run --rm -T web pnpm db:migrate
docker compose run --rm -T web pnpm db:seed
docker compose up -d --remove-orphans
say "Đang chờ web khởi động..."
for i in $(seq 1 60); do
  if docker compose exec -T web node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >/dev/null 2>&1; then
    ok "Web đã chạy"; break; fi
  sleep 3
  [[ $i -eq 60 ]] && warn "Web chưa phản hồi sau 3 phút. Xem log: docker compose -f $APP_DIR/docker-compose.yml logs web"
done

# ---------------------------------------------------------------- Xong
title "Hoàn tất"
ok "Truy cập: ${c_b}https://$DOMAIN${c_0}"
say "Bước tiếp theo:"
say "  1. Đăng nhập bằng ${c_b}$OWNER_EMAIL${c_0} - tài khoản này trở thành Chủ sở hữu."
say "  2. Admin › Tài khoản của tôi: bật xác thực 2 bước (bắt buộc cho cập nhật, xoá dữ liệu...)."
say "  3. Admin › Cài đặt: nhập thông tin pháp nhân. Admin › Nhà cung cấp AI / Kênh gửi: cấu hình."
say "  4. Cập nhật phiên bản mới: Admin › Cập nhật hệ thống (hoặc: sudo bash $APP_DIR/deploy/update.sh)."
[[ "$MODE" == "1" ]] && say "  Kiểm tra tunnel: Cloudflare Zero Trust › Tunnels phải báo ${c_b}HEALTHY${c_0}."
warn "Sao lưu file $APP_DIR/.env ra nơi an toàn - chứa khoá mã hoá dữ liệu ứng viên."
