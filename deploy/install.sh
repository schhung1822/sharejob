#!/usr/bin/env bash
# =============================================================================
#  AI-CV by noti.vn - cài đặt lên VPS bằng Docker (Ubuntu 22.04+/Debian 12+)
#
#  Chạy:  curl -fsSL <link raw của file này> -o install.sh && sudo bash install.sh
#     hoặc trong thư mục mã nguồn:  sudo bash deploy/install.sh
#     hoặc từ máy bạn qua SSH (kiểm tra VPS trước):  bash deploy/remote-install.sh user@ip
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

DEFAULT_REPO="schhung1822/sharejob"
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
apt-get install -y -qq ca-certificates curl git openssl jq iproute2 >/dev/null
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
  if [[ ! "$GH_REPO" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]]; then warn "Repository có dạng owner/ten-repo."; continue; fi
  if [[ ! "$GH_BRANCH" =~ ^[A-Za-z0-9_][A-Za-z0-9_./-]*$ || "$GH_BRANCH" == *..* ]]; then warn "Tên nhánh không hợp lệ."; continue; fi
  # Token đưa vào header qua stdin (không nằm trong dòng lệnh - `ps` không thấy)
  code=$(printf 'Authorization: Basic %s\n' "$(printf '%s:%s' "$GH_USER" "$GH_TOKEN" | base64 | tr -d '\n')" |
    curl -s -o /dev/null -w '%{http_code}' -H @- "https://api.github.com/repos/$GH_REPO/branches/$GH_BRANCH" || true)
  case "$code" in
    200) ok "Token đọc được $GH_REPO (nhánh $GH_BRANCH)"; break ;;
    401) warn "Token không hợp lệ hoặc đã hết hạn." ;;
    404) warn "Không thấy repo/nhánh, hoặc token thiếu quyền repo." ;;
    *)   warn "GitHub trả mã $code. Kiểm tra mạng rồi nhập lại." ;;
  esac
done
AUTH_HEADER="Authorization: Basic $(printf '%s:%s' "$GH_USER" "$GH_TOKEN" | base64 | tr -d '\n')"
# Token qua biến môi trường của riêng lệnh git (không nằm trong dòng lệnh, không ghi vào .git/config)
git_auth() { GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=http.extraHeader GIT_CONFIG_VALUE_0="$AUTH_HEADER" git "$@"; }

ask "Thư mục cài đặt" "$DEFAULT_DIR"; APP_DIR="$REPLY"
[[ "$APP_DIR" =~ ^/[A-Za-z0-9_./-]+$ ]] || die "Thư mục cài đặt phải là đường dẫn tuyệt đối, chỉ gồm chữ, số, . _ - /"
# Production chạy theo bản phát hành: tag semver ổn định mới nhất (bỏ pre-release); repo chưa có tag thì đầu nhánh
STABLE_TAG_RE='^v?[0-9]+\.[0-9]+\.[0-9]+$'
latest_stable_tag() {
  git -C "$APP_DIR" tag -l | grep -E "$STABLE_TAG_RE" \
    | sed -E 's/^(v?)([0-9]+)\.([0-9]+)\.([0-9]+)$/\2 \3 \4 &/' \
    | sort -k1,1n -k2,2n -k3,3n | tail -n1 | awk '{print $4}' || true
}
EXISTING=""
if [[ -d "$APP_DIR/.git" ]]; then
  EXISTING=1
  ok "Đã có mã nguồn tại $APP_DIR - cập nhật lên bản phát hành mới nhất"
  git -C "$APP_DIR" remote set-url origin "https://github.com/$GH_REPO.git"
else
  mkdir -p "$(dirname "$APP_DIR")"
  git_auth clone -q --branch "$GH_BRANCH" "https://github.com/$GH_REPO.git" "$APP_DIR"
  ok "Đã tải mã nguồn vào $APP_DIR"
fi
git_auth -C "$APP_DIR" fetch -q --prune --force origin \
  "+refs/heads/$GH_BRANCH:refs/remotes/origin/$GH_BRANCH" "+refs/tags/*:refs/tags/*"
INSTALL_TAG="$(latest_stable_tag)"
if [[ -n "$INSTALL_TAG" ]]; then
  INSTALL_REF="$(git -C "$APP_DIR" rev-parse --verify "refs/tags/$INSTALL_TAG^{commit}")"
else
  INSTALL_REF="$(git -C "$APP_DIR" rev-parse "origin/$GH_BRANCH")"
fi
if [[ -n "$EXISTING" ]] && [[ "$(git -C "$APP_DIR" rev-parse HEAD)" != "$INSTALL_REF" ]] \
  && git -C "$APP_DIR" merge-base --is-ancestor "$INSTALL_REF" HEAD 2>/dev/null; then
  # Không tự hạ phiên bản khi chạy lại script (VD chỉ để đổi domain)
  ok "Đang chạy bản mới hơn ${INSTALL_TAG:-đầu nhánh $GH_BRANCH} - giữ nguyên mã nguồn"
else
  git -C "$APP_DIR" checkout -q -B "$GH_BRANCH" "$INSTALL_REF"
  if [[ -n "$INSTALL_TAG" ]]; then ok "Phiên bản: $INSTALL_TAG"; else warn "Repo chưa có tag phát hành - dùng đầu nhánh $GH_BRANCH"; fi
fi
cd "$APP_DIR"
mkdir -p deploy/generated deploy/certs deploy/state backups
chmod 700 backups deploy/certs # bản sao lưu DB/.env/cấu hình và khoá chứng chỉ: chỉ root

# ---------------------------------------------------------------- Domain
title "3. Domain và SSL"

# Chương trình đang giữ cổng (rỗng = cổng trống). Container của chính AI-CV coi như trống.
port_owner() {
  local port="$1" line proc name
  line=$(ss -ltnpH "sport = :$port" 2>/dev/null | head -n1 || true)
  [[ -z "$line" ]] && return 0
  proc=$(sed -n 's/.*users:(("\([^"]*\)".*/\1/p' <<<"$line")
  if [[ "$proc" == docker-proxy* || -z "$proc" ]]; then
    name=$(docker ps --filter "publish=$port" --format '{{.Names}}' 2>/dev/null | head -n1 || true)
    [[ "$name" == ai-cv-* ]] && return 0
    echo "docker:${name:-không rõ}"
  else
    echo "$proc"
  fi
}
free_port() { local p="$1"; while ss -ltnH "sport = :$p" 2>/dev/null | grep -q .; do p=$((p + 1)); done; echo "$p"; }

say "Chọn cách dùng domain:"
say "  ${c_b}1${c_0}) Cloudflare Tunnel - không cần cổng 80/443 (${c_b}khuyên dùng khi VPS đã có dự án khác${c_0})"
say "  ${c_b}2${c_0}) Trỏ domain về IP VPS qua Cloudflare proxy (đám mây cam) + Cloudflare Origin Certificate"
say "  ${c_b}3${c_0}) Trỏ domain thẳng về IP VPS - SSL Let's Encrypt tự động"
while :; do ask "Lựa chọn (1/2/3)" "1"; [[ "$REPLY" =~ ^[123]$ ]] && break; done
MODE="$REPLY"
while :; do
  ask "Domain (VD: ai.gioithieu.vn)"; DOMAIN="${REPLY#http*://}"; DOMAIN="${DOMAIN%%/*}"
  # Domain được ghi vào cấu hình Nginx/Caddy/Traefik và .env - chỉ nhận tên miền hợp lệ
  [[ "$DOMAIN" =~ ^([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$ ]] && break
  warn "Domain chưa đúng định dạng (chỉ chữ, số, dấu - và dấu chấm)."
done
PUBLIC_IP=$(curl -fsS4 --max-time 5 https://api.ipify.org || echo "")
OLD_WEB_PORT=$(grep -E '^WEB_PORT=' .env 2>/dev/null | cut -d= -f2 || true)
WEB_PORT="${OLD_WEB_PORT:-$(free_port 3100)}"

CF_TUNNEL_TOKEN=""; PROFILES=""; TRUST_CF="false"; DEPLOY_MODE=""; PROXY_KIND="none"; LE_EMAIL=""
COMPOSE_FILES="docker-compose.yml"
rm -f deploy/generated/compose.proxy.yml

read_origin_cert() { # đọc Origin Certificate + key vào $1.pem/$1.key
  local dest="$1"
  say "Tạo chứng chỉ: Cloudflare › $DOMAIN › SSL/TLS › Origin Server › Create Certificate (PEM)."
  say "Đặt SSL/TLS mode = ${c_b}Full (strict)${c_0}. Bản ghi A của $DOMAIN trỏ về ${c_b}${PUBLIC_IP:-IP VPS}${c_0}, bật đám mây cam."
  say "Dán ${c_b}Origin Certificate${c_0} (từ -----BEGIN CERTIFICATE----- đến -----END CERTIFICATE-----):"
  read_block "-----END CERTIFICATE-----"; printf '%s' "$REPLY" > "$dest.pem"
  say "Dán ${c_b}Private Key${c_0} (từ -----BEGIN PRIVATE KEY----- đến -----END PRIVATE KEY-----):"
  read_block "-----END PRIVATE KEY-----"; printf '%s' "$REPLY" > "$dest.key"
  chmod 600 "$dest.key"
  openssl x509 -in "$dest.pem" -noout >/dev/null 2>&1 || die "Chứng chỉ không hợp lệ. Chạy lại và dán đúng nội dung PEM."
  openssl pkey -in "$dest.key" -noout >/dev/null 2>&1 || die "Private key không hợp lệ."
  ok "Đã lưu Origin Certificate (hết hạn $(openssl x509 -in "$dest.pem" -noout -enddate | cut -d= -f2))"
  return 0
}

check_dns_direct() {
  local resolved
  resolved=$(getent ahostsv4 "$DOMAIN" | awk 'NR==1{print $1}' || true)
  if [[ -n "$PUBLIC_IP" && "$resolved" != "$PUBLIC_IP" ]]; then
    warn "$DOMAIN đang trỏ về '${resolved:-chưa có}', IP VPS là $PUBLIC_IP."
    warn "Tạo bản ghi DNS A: $DOMAIN → $PUBLIC_IP (nếu dùng Cloudflare thì để đám mây XÁM) rồi tiếp tục."
    ask_yn "Tiếp tục cài đặt?" y || die "Đã dừng. Chạy lại script sau khi trỏ DNS."
  else
    ok "$DOMAIN đã trỏ về $PUBLIC_IP"
  fi
  return 0
}

# Dải IP Cloudflare (lấy mới, lỗi mạng thì dùng danh sách dự phòng). Dùng để CHỈ tin CF-Connecting-IP
# khi yêu cầu thật sự đi qua Cloudflare - ai gọi thẳng IP VPS không giả được IP (rate limit, nhật ký đồng ý).
CF_FALLBACK_V4="173.245.48.0/20 103.21.244.0/22 103.22.200.0/22 103.31.4.0/22 141.101.64.0/18 108.162.192.0/18 190.93.240.0/20 188.114.96.0/20 197.234.240.0/22 198.41.128.0/17 162.158.0.0/15 104.16.0.0/13 104.24.0.0/14 172.64.0.0/13 131.0.72.0/22"
CF_FALLBACK_V6="2400:cb00::/32 2606:4700::/32 2803:f800::/32 2405:b500::/32 2405:8100::/32 2a06:98c0::/29 2c0f:f248::/32"
cf_ranges() {
  if [[ -z "${CF_RANGES:-}" ]]; then
    local v4 v6
    v4=$(curl -fsS --max-time 10 https://www.cloudflare.com/ips-v4 | tr '\n' ' ' || true)
    v6=$(curl -fsS --max-time 10 https://www.cloudflare.com/ips-v6 | tr '\n' ' ' || true)
    [[ "$v4" =~ ^[0-9./\ ]+$ ]] || v4="$CF_FALLBACK_V4"
    [[ "$v6" =~ ^[0-9a-fA-F:./\ ]+$ ]] || v6="$CF_FALLBACK_V6"
    CF_RANGES="$(echo $v4 $v6)"
  fi
  printf '%s' "$CF_RANGES"
}

# ---- Proxy có sẵn trên VPS: Nginx (cài trên máy) ----
setup_host_nginx() {
  local conf_dir site ssl_dir="/etc/nginx/ssl/ai-cv" v6_80="" v6_443=""
  # Chỉ nghe IPv6 khi máy có IPv6 (một số VPS tắt IPv6 - nginx sẽ lỗi nếu nghe [::])
  if [[ -s /proc/net/if_inet6 ]]; then v6_80="    listen [::]:80;"; v6_443="    listen [::]:443 ssl;"; fi
  # Chỉ dùng sites-available khi nginx.conf thật sự include sites-enabled (bản nginx.org chỉ include conf.d)
  if [[ -d /etc/nginx/sites-available ]] && nginx -T 2>/dev/null | grep -qE '^[[:space:]]*include[[:space:]]+/etc/nginx/sites-enabled/'; then
    conf_dir=/etc/nginx/sites-available; else conf_dir=/etc/nginx/conf.d; mkdir -p "$conf_dir"; fi
  site="$conf_dir/ai-cv-$DOMAIN.conf"
  [[ -f "$site" ]] && cp "$site" "backups/nginx-$DOMAIN-$(date +%s).conf.bak"
  # IP thật của người dùng: KHÔNG nối X-Forwarded-For do client gửi (app đọc IP đầu tiên → giả được).
  # Qua Cloudflare: realip chỉ tin CF-Connecting-IP khi kết nối đến từ dải IP Cloudflare.
  local realip="" r
  if [[ "$MODE" == "2" ]]; then
    for r in $(cf_ranges); do realip+="    set_real_ip_from $r;"$'\n'; done
    realip+="    real_ip_header CF-Connecting-IP;"
  fi
  local fwd="
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$remote_addr;
        proxy_set_header CF-Connecting-IP \$remote_addr;
        proxy_set_header X-Forwarded-Proto \$scheme;"
  local common="
    client_max_body_size 10m;
$realip
    location / {
        proxy_pass http://127.0.0.1:$WEB_PORT;
        proxy_http_version 1.1;$fwd
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection \"upgrade\";
        proxy_read_timeout 120s;
    }
    # Endpoint MCP: URL chứa khoá (?key=...) - không ghi access log
    location = /mcp {
        access_log off;
        proxy_pass http://127.0.0.1:$WEB_PORT;
        proxy_http_version 1.1;$fwd
        proxy_read_timeout 60s;
    }"
  if [[ "$MODE" == "2" ]]; then
    mkdir -p "$ssl_dir"; read_origin_cert "$ssl_dir/$DOMAIN"
    cat > "$site" <<EOF
# AI-CV ($DOMAIN) - tạo bởi deploy/install.sh. Không ảnh hưởng các site khác.
server {
    listen 80;
$v6_80
    server_name $DOMAIN;
    return 301 https://\$host\$request_uri;
}
server {
    listen 443 ssl;
$v6_443
    http2 on;
    server_name $DOMAIN;
    ssl_certificate     $ssl_dir/$DOMAIN.pem;
    ssl_certificate_key $ssl_dir/$DOMAIN.key;
$common
}
EOF
  else
    check_dns_direct
    cat > "$site" <<EOF
# AI-CV ($DOMAIN) - tạo bởi deploy/install.sh. Không ảnh hưởng các site khác. SSL do certbot thêm.
server {
    listen 80;
$v6_80
    server_name $DOMAIN;
$common
}
EOF
  fi
  local enabled="$site"
  if [[ "$conf_dir" == /etc/nginx/sites-available ]]; then enabled="/etc/nginx/sites-enabled/ai-cv-$DOMAIN.conf"; ln -sf "$site" "$enabled"; fi
  if ! nginx -t >/dev/null 2>&1; then
    # nginx < 1.25 (VD Ubuntu 24.04) không có "http2 on;" - dùng cú pháp cũ
    sed -i 's/^    http2 on;$//; s/listen 443 ssl;/listen 443 ssl http2;/; s/listen \[::\]:443 ssl;/listen [::]:443 ssl http2;/' "$site"
  fi
  if ! nginx -t; then
    [[ "$enabled" != "$site" ]] && rm -f "$enabled"
    local bak; bak=$(ls -t "backups/nginx-$DOMAIN-"*.conf.bak 2>/dev/null | head -n1 || true)
    if [[ -n "$bak" ]]; then cp "$bak" "$site"; [[ "$enabled" != "$site" ]] && ln -sf "$site" "$enabled"; else rm -f "$site"; fi
    die "Cấu hình Nginx cho $DOMAIN lỗi - đã gỡ ra, Nginx và các site khác giữ nguyên."
  fi
  systemctl reload nginx 2>/dev/null || nginx -s reload
  ok "Đã thêm site $DOMAIN vào Nginx ($site)"
  if [[ "$MODE" == "3" ]]; then
    apt-get install -y -qq certbot python3-certbot-nginx >/dev/null
    if certbot --nginx -d "$DOMAIN" -m "$LE_EMAIL" --agree-tos --redirect -n; then ok "Đã cấp SSL Let's Encrypt (tự gia hạn)"; else
      warn "Chưa cấp được SSL. Kiểm tra DNS rồi chạy: certbot --nginx -d $DOMAIN"; fi
  fi
}

# ---- Proxy có sẵn: Caddy (cài trên máy) ----
setup_host_caddy() {
  local cf=/etc/caddy/Caddyfile tls_line="" ssl_dir=/etc/caddy/ai-cv
  [[ -f "$cf" ]] || die "Không thấy $cf."
  cp "$cf" "backups/Caddyfile-host-$(date +%s).bak"
  if [[ "$MODE" == "2" ]]; then mkdir -p "$ssl_dir"; read_origin_cert "$ssl_dir/$DOMAIN"; chown -R caddy:caddy "$ssl_dir" 2>/dev/null || true
    tls_line="	tls $ssl_dir/$DOMAIN.pem $ssl_dir/$DOMAIN.key"
    # Chỉ giữ CF-Connecting-IP khi yêu cầu đến từ Cloudflare (gọi thẳng IP VPS không giả được IP)
    tls_line+=$'\n'"	@not_cf not remote_ip $(cf_ranges)"$'\n'"	request_header @not_cf -CF-Connecting-IP"
  else check_dns_direct; fi
  sed -i "/^# >>> ai-cv $DOMAIN/,/^# <<< ai-cv $DOMAIN/d" "$cf"
  cat >> "$cf" <<EOF

# >>> ai-cv $DOMAIN (tạo bởi deploy/install.sh)
$DOMAIN {
$tls_line
	encode zstd gzip
	reverse_proxy 127.0.0.1:$WEB_PORT
}
# <<< ai-cv $DOMAIN
EOF
  caddy validate --config "$cf" >/dev/null 2>&1 || { cp "$(ls -t backups/Caddyfile-host-*.bak | head -n1)" "$cf"; die "Caddyfile lỗi - đã khôi phục bản cũ."; }
  systemctl reload caddy
  ok "Đã thêm $DOMAIN vào Caddy trên máy ($cf)"
}

# ---- Proxy có sẵn chạy trong Docker (Traefik, nginx-proxy, ...) ----
# Container chuyển tiếp TCP: chỉ nó nối vào mạng của proxy, tên riêng "ai-cv-web" (xem ghi chú trong file sinh ra)
LINK_IMAGE="alpine/socat:1.8.1.3"
setup_docker_proxy() {
  local ctr="$1" image nets net args entry resolver
  image=$(docker inspect -f '{{.Config.Image}}' "$ctr")
  nets=$(docker inspect -f '{{range $k, $v := .NetworkSettings.Networks}}{{$k}} {{end}}' "$ctr")
  net=$(tr ' ' '\n' <<<"$nets" | grep -vE '^(bridge|host|none)?$' | head -n1 || true)
  [[ -n "$net" ]] || die "Container $ctr chỉ dùng mạng mặc định - không nối được. Dùng lựa chọn 1 (Cloudflare Tunnel) hoặc cấu hình tay."
  ok "Proxy: $ctr ($image) · mạng Docker: $net"
  args=$(docker inspect -f '{{join .Args " "}} {{join .Config.Cmd " "}}' "$ctr" 2>/dev/null || true)
  {
    echo "# Tạo bởi deploy/install.sh - nối AI-CV vào mạng của proxy $ctr"
    echo "# Chỉ container ai-cv-link (tên riêng) vào mạng đó, web thì KHÔNG: Docker gắn tên service (web) làm tên DNS"
    echo "# trên mọi mạng container tham gia, trùng với service web của dự án khác thì proxy của họ lúc gọi nhầm sang AI-CV."
    echo "services:"
    echo "  ai-cv-link:"
    echo "    image: $LINK_IMAGE"
    echo "    container_name: ai-cv-link"
    echo "    restart: unless-stopped"
    echo "    # Chuyển tiếp TCP thuần (giữ nguyên mọi header) sang web ở mạng riêng của AI-CV, gọi bằng tên container"
    echo "    command: [\"TCP-LISTEN:3000,fork,reuseaddr\", \"TCP:ai-cv-web-1:3000\"]"
    echo "    depends_on: [web]"
    echo "    read_only: true"
    echo "    cap_drop: [ALL]"
    echo "    security_opt: [\"no-new-privileges:true\"]"
    echo "    networks:"
    echo "      default: {}"
    echo "      edge:"
    echo "        aliases: [ai-cv-web]"
    case "$image" in
      *traefik*)
        entry=$(grep -oE 'entrypoints\.[A-Za-z0-9_-]+\.address=:443' <<<"$args" | head -n1 | cut -d. -f2 || true)
        resolver=$(grep -oE 'certificatesresolvers\.[A-Za-z0-9_-]+\.' <<<"$args" | head -n1 | cut -d. -f2 || true)
        echo "    labels:"
        echo "      traefik.enable: \"true\""
        echo "      traefik.docker.network: \"$net\""
        echo "      traefik.http.routers.ai-cv.rule: \"Host(\`$DOMAIN\`)\""
        echo "      traefik.http.routers.ai-cv.entrypoints: \"${entry:-websecure}\""
        echo "      traefik.http.routers.ai-cv.tls: \"true\""
        [[ -n "$resolver" && "$MODE" == "3" ]] && echo "      traefik.http.routers.ai-cv.tls.certresolver: \"$resolver\""
        echo "      traefik.http.services.ai-cv.loadbalancer.server.port: \"3000\""
        PROXY_NOTE="Traefik tự nhận domain $DOMAIN qua label (entrypoint ${entry:-websecure}${resolver:+, certresolver $resolver})."
        [[ "$MODE" == "2" ]] && PROXY_NOTE+=" Chế độ Cloudflare: Traefik dùng chứng chỉ mặc định - đặt SSL/TLS mode Full (không strict) hoặc thêm Origin Certificate vào Traefik."
        ;;
      *nginx-proxy*|*jwilder*|*nginxproxy*)
        echo "    environment:"
        echo "      VIRTUAL_HOST: \"$DOMAIN\""
        echo "      VIRTUAL_PORT: \"3000\""
        [[ "$MODE" == "3" ]] && { echo "      LETSENCRYPT_HOST: \"$DOMAIN\""; echo "      LETSENCRYPT_EMAIL: \"$LE_EMAIL\""; }
        PROXY_NOTE="nginx-proxy tự nhận domain $DOMAIN qua VIRTUAL_HOST."
        ;;
      *)
        PROXY_NOTE="Thêm vào cấu hình của $ctr: domain $DOMAIN → http://ai-cv-web:3000 (cùng mạng $net), rồi tải lại proxy đó."
        ;;
    esac
    echo "networks:"
    echo "  edge:"
    echo "    external: true"
    echo "    name: $net"
  } > deploy/generated/compose.proxy.yml
  COMPOSE_FILES="docker-compose.yml:deploy/generated/compose.proxy.yml"
  if [[ "$MODE" == "2" ]]; then warn "Với proxy trong Docker, Origin Certificate cần được cài vào chính proxy đó."; fi
  return 0
}

use_existing_proxy() { # $1 = chủ cổng 80/443
  local owner="$1"
  say
  warn "Cổng 80/443 đang được dùng bởi ${c_b}$owner${c_0} (thường là proxy của dự án khác, VD n8n)."
  say "AI-CV sẽ ${c_b}không${c_0} chiếm cổng này. Web chạy ở 127.0.0.1:$WEB_PORT và được thêm vào proxy đang có - các dự án khác giữ nguyên."
  [[ "$MODE" == "3" ]] && { ask "Email nhận thông báo SSL (Let's Encrypt)" "admin@$DOMAIN"; LE_EMAIL="$REPLY"; }
  case "$owner" in
    nginx*) PROXY_KIND="nginx"; setup_host_nginx ;;
    caddy*) PROXY_KIND="caddy-host"; setup_host_caddy ;;
    docker:*) PROXY_KIND="$owner"; setup_docker_proxy "${owner#docker:}" ;;
    *)
      PROXY_KIND="manual"
      PROXY_NOTE="Cấu hình $owner chuyển $DOMAIN → http://127.0.0.1:$WEB_PORT (giữ Host header, thêm X-Forwarded-For/Proto, cho phép upload 10MB)."
      warn "$PROXY_NOTE"
      ;;
  esac
  return 0
}

PROXY_NOTE=""
case "$MODE" in
  1)
    DEPLOY_MODE="cloudflare-tunnel"; PROFILES="tunnel"; TRUST_CF="true"
    say
    say "Tạo tunnel: Cloudflare Zero Trust › Networks › Tunnels › Create a tunnel › Cloudflared."
    say "Đặt tên, chọn môi trường Docker, sao chép ${c_b}token${c_0} (chuỗi dài sau --token)."
    say "Tab Public Hostname: Hostname = ${c_b}$DOMAIN${c_0}, Service = ${c_b}HTTP${c_0} · ${c_b}web:3000${c_0}"
    say "Nếu VPS đã có cloudflared cho dự án khác: có thể thêm Public Hostname vào tunnel đó với Service ${c_b}http://localhost:$WEB_PORT${c_0} và bỏ trống token bên dưới."
    read -r -s -p "Cloudflare Tunnel token (Enter để bỏ qua nếu dùng tunnel có sẵn): " CF_TUNNEL_TOKEN </dev/tty; echo
    CF_TUNNEL_TOKEN="${CF_TUNNEL_TOKEN##*--token }"
    [[ -z "$CF_TUNNEL_TOKEN" ]] && { PROFILES=""; PROXY_KIND="existing-tunnel"; PROXY_NOTE="Tunnel có sẵn: Public Hostname $DOMAIN → http://localhost:$WEB_PORT"; }
    ;;
  2|3)
    [[ "$MODE" == "2" ]] && { DEPLOY_MODE="cloudflare-origin"; TRUST_CF="true"; } || { DEPLOY_MODE="direct"; TRUST_CF="false"; }
    OWNER80=$(port_owner 80); OWNER443=$(port_owner 443)
    if [[ -n "$OWNER80$OWNER443" ]]; then
      use_existing_proxy "${OWNER443:-$OWNER80}"
    else
      PROFILES="proxy"; PROXY_KIND="own-caddy"
      if [[ "$MODE" == "2" ]]; then
        read_origin_cert deploy/certs/origin
        cat > deploy/generated/Caddyfile <<EOF
# Tạo bởi deploy/install.sh - Cloudflare proxy + Origin Certificate
{
	servers {
		trusted_proxies static $(cf_ranges)
		client_ip_headers CF-Connecting-IP X-Forwarded-For
	}
}

$DOMAIN {
	tls /etc/caddy/certs/origin.pem /etc/caddy/certs/origin.key
	encode zstd gzip
	header -Server
	# {client_ip} = CF-Connecting-IP chỉ khi kết nối đến từ Cloudflare; gọi thẳng IP VPS thì là IP thật
	reverse_proxy web:3000 {
		header_up CF-Connecting-IP {client_ip}
	}
}

http://$DOMAIN {
	redir https://{host}{uri} permanent
}
EOF
      else
        ask "Email nhận thông báo SSL (Let's Encrypt)" "admin@$DOMAIN"; LE_EMAIL="$REPLY"
        check_dns_direct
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
      fi
      if command -v ufw >/dev/null && ufw status | grep -q active; then
        ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; ufw allow 443/udp >/dev/null; ok "Đã mở cổng 80/443 trên ufw"
      fi
    fi
    ;;
esac
[[ -f deploy/generated/Caddyfile ]] || printf '# Không dùng Caddy riêng của AI-CV\n:80 {\n\trespond 404\n}\n' > deploy/generated/Caddyfile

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
say "Đăng nhập Google cho ứng viên: cấu hình trong ${c_b}Admin › Đăng nhập Google${c_0} sau khi cài (có hướng dẫn từng bước)."
G_ID="$(old AUTH_GOOGLE_ID)"; G_SECRET="$(old AUTH_GOOGLE_SECRET)"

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

# Đăng nhập Google: cấu hình trong Admin › Đăng nhập Google (2 dòng trên chỉ dùng nếu chưa cấu hình trong Admin)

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
COMPOSE_FILE=$COMPOSE_FILES
PROXY_KIND=$PROXY_KIND
WEB_PORT=$WEB_PORT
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
export GIT_SHA GIT_TAG BUILD_TIME
GIT_SHA="$(git rev-parse HEAD)"; BUILD_TIME="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
# Tag ổn định gắn đúng commit đang build (rỗng nếu build từ nhánh) - Admin › Cập nhật hệ thống hiển thị
GIT_TAG="$(git tag --points-at HEAD | grep -E "$STABLE_TAG_RE" | head -n1 || true)"
docker compose build
docker compose up -d postgres redis
say "Đang tạo cấu trúc cơ sở dữ liệu..."
docker compose run --rm -T web pnpm db:migrate
docker compose run --rm -T web pnpm db:seed
[[ "$PROFILES" == *proxy* ]] || docker compose rm -sf caddy >/dev/null 2>&1 || true
docker compose up -d --remove-orphans
say "Đang chờ web khởi động..."
for i in $(seq 1 60); do
  if docker compose exec -T web node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >/dev/null 2>&1; then
    ok "Web đã chạy"; break; fi
  sleep 3
  [[ $i -eq 60 ]] && warn "Web chưa phản hồi sau 3 phút. Xem log: docker compose -f $APP_DIR/docker-compose.yml logs web"
done

# ---------------------------------------------------------------- Kiểm tra domain
title "6. Kiểm tra domain"
if [[ "$PROXY_KIND" == "existing-tunnel" ]]; then
  say "Dùng tunnel có sẵn: thêm Public Hostname $DOMAIN → http://localhost:$WEB_PORT rồi chạy: sudo bash $APP_DIR/deploy/doctor.sh"
else
  bash deploy/doctor.sh || warn "Domain chưa vào AI-CV - làm theo hướng dẫn phía trên, rồi chạy lại: sudo bash $APP_DIR/deploy/doctor.sh"
fi

# ---------------------------------------------------------------- Xong
title "Hoàn tất"
ok "Truy cập: ${c_b}https://$DOMAIN${c_0}"
[[ -n "$PROXY_NOTE" ]] && say "  ${c_ylw}Proxy:${c_0} $PROXY_NOTE"
say
say "${c_b}Đăng nhập lần đầu${c_0} (chưa cần Google) - mở link dưới đây, dùng 1 lần, hết hạn sau 15 phút:"
docker compose exec -T web pnpm -s admin:login-link "$OWNER_EMAIL" 2>/dev/null || warn "Chưa tạo được link. Chạy: cd $APP_DIR && docker compose exec web pnpm -s admin:login-link"
say "Tạo link mới bất cứ lúc nào: ${c_b}cd $APP_DIR && docker compose exec web pnpm -s admin:login-link${c_0}"
say "Domain ra trang dự án khác (VD n8n)? Chạy: ${c_b}sudo bash $APP_DIR/deploy/doctor.sh${c_0}"
say
say "Bước tiếp theo:"
say "  1. Đăng nhập bằng link trên, đồng ý điều khoản - tài khoản ${c_b}$OWNER_EMAIL${c_0} trở thành Chủ sở hữu."
say "  2. Admin › Tài khoản của tôi: đặt ${c_b}mật khẩu${c_0} để lần sau đăng nhập tại https://$DOMAIN/dang-nhap/quan-tri"
say "     (hoặc: cd $APP_DIR && docker compose exec web pnpm -s admin:set-password)."
say "     Admin › ${c_b}Đăng nhập Google${c_0}: nhập Client ID/Secret để ứng viên đăng nhập bằng Google."
say "  3. Admin › Tài khoản của tôi: bật xác thực 2 bước (bắt buộc cho cập nhật, xoá dữ liệu...)."
say "  4. Admin › Cài đặt: thông tin pháp nhân. Admin › Nhà cung cấp AI / Kênh gửi: cấu hình."
say "  5. Cập nhật phiên bản mới: Admin › Cập nhật hệ thống (hoặc: sudo bash $APP_DIR/deploy/update.sh)."
[[ "$MODE" == "1" && -n "$CF_TUNNEL_TOKEN" ]] && say "  Kiểm tra tunnel: Cloudflare Zero Trust › Tunnels phải báo ${c_b}HEALTHY${c_0}."
warn "Sao lưu file $APP_DIR/.env ra nơi an toàn - chứa khoá mã hoá dữ liệu ứng viên."
