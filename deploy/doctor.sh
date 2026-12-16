#!/usr/bin/env bash
# =============================================================================
#  AI-CV - kiểm tra domain có trỏ đúng vào AI-CV không, tìm nguyên nhân và sửa.
#  Dùng khi mở domain mà ra dự án khác (VD n8n).
#
#  Chạy:  sudo bash /opt/ai-cv/deploy/doctor.sh        (thêm --yes để tự đồng ý mọi bước sửa)
#  Script chỉ đọc; mọi thay đổi đều hỏi trước, có sao lưu và tự khôi phục nếu lỗi.
# =============================================================================
set -uo pipefail

c_red=$'\e[31m'; c_grn=$'\e[32m'; c_ylw=$'\e[33m'; c_blu=$'\e[36m'; c_b=$'\e[1m'; c_0=$'\e[0m'
say()  { printf '%s\n' "$*"; }
ok()   { printf '%s✓%s %s\n' "$c_grn" "$c_0" "$*"; }
warn() { printf '%s!%s %s\n' "$c_ylw" "$c_0" "$*"; }
bad()  { printf '%s✗%s %s\n' "$c_red" "$c_0" "$*"; }
title(){ printf '\n%s%s== %s ==%s\n' "$c_b" "$c_blu" "$*" "$c_0"; }
AUTO_YES=0; [[ "${1:-}" == "--yes" || "${1:-}" == "-y" ]] && AUTO_YES=1
ask_yn() { [[ $AUTO_YES == 1 ]] && { say "$1 → có"; return 0; }; local a; read -r -p "$1 [$( [[ $2 == y ]] && echo Y/n || echo y/N )]: " a </dev/tty; a="${a:-$2}"; [[ "$a" =~ ^[YyCc] ]]; }

[[ $EUID -eq 0 ]] || { bad "Chạy bằng quyền root: sudo bash $0"; exit 1; }
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$APP_DIR" || exit 1
[[ -f .env ]] || { bad "Không thấy $APP_DIR/.env - chạy deploy/install.sh trước."; exit 1; }
env_get() { grep -E "^$1=" .env | tail -n1 | cut -d= -f2-; }
DOMAIN="$(env_get DOMAIN)"; WEB_PORT="$(env_get WEB_PORT)"; WEB_PORT="${WEB_PORT:-3100}"
PROXY_KIND="$(env_get PROXY_KIND)"; DEPLOY_MODE="$(env_get DEPLOY_MODE)"
[[ -n "$DOMAIN" ]] || { bad "Chưa có DOMAIN trong .env."; exit 1; }
mkdir -p backups
FIXED=0

# Trả lời của AI-CV ở /api/health có dạng {"ok":true,"version":...,"sha":...}
is_aicv() { grep -q '"sha"' <<<"$1" && grep -q '"version"' <<<"$1"; }
fetch() { curl -s --noproxy '*' --max-time 10 "$@" 2>/dev/null || true; }
check_local_proxy() { # qua proxy trên chính máy này (cổng 443, rồi 80)
  LOCAL443=$(fetch -k --resolve "$DOMAIN:443:127.0.0.1" "https://$DOMAIN/api/health")
}

title "Kiểm tra $DOMAIN"
say "Thư mục: $APP_DIR · chế độ: ${DEPLOY_MODE:-?} · proxy: ${PROXY_KIND:-?} · cổng web: 127.0.0.1:$WEB_PORT"

# ---- 1. Web AI-CV có chạy không
WEB=$(fetch "http://127.0.0.1:$WEB_PORT/api/health")
if is_aicv "$WEB"; then ok "Web AI-CV đang chạy ở 127.0.0.1:$WEB_PORT"; else
  bad "Web AI-CV không trả lời ở 127.0.0.1:$WEB_PORT."
  say "  Xem: cd $APP_DIR && docker compose ps && docker compose logs --tail 50 web"
  exit 1
fi

# ---- 1b. Web AI-CV có mang tên DNS "web" trên mạng Docker của dự án khác không
# Docker gắn tên service (web) làm tên DNS trên MỌI mạng container tham gia. Proxy của dự án khác hay gọi "web:<cổng>",
# nên DNS xoay vòng giữa hai container: domain của dự án đó thi thoảng hiện AI-CV.
LINK_IMAGE="alpine/socat:1.8.1.3" # giữ trùng với deploy/install.sh (có test)

# $1 = compose.proxy.yml cũ (web nối thẳng vào mạng proxy), $2 = bản mới: service web đổi thành ai-cv-link
# (container chuyển tiếp TCP riêng; nhãn Traefik / biến nginx-proxy của bản cũ giữ nguyên, chuyển theo)
migrate_overlay() {
  awk -v img="$LINK_IMAGE" '
    NR == 1 && /^# Tạo bởi deploy\/install\.sh/ {
      print "# Tạo bởi deploy/install.sh - nối AI-CV vào mạng của proxy (chuyển từ bản cũ bởi deploy/doctor.sh)"
      print "# Chỉ container ai-cv-link (tên riêng) vào mạng đó, web thì KHÔNG: Docker gắn tên service (web) làm tên DNS"
      print "# trên mọi mạng container tham gia, trùng với service web của dự án khác thì proxy của họ lúc gọi nhầm sang AI-CV."
      next }
    $0 == "  web:" && !done {
      print "  ai-cv-link:"
      print "    image: " img
      print "    container_name: ai-cv-link"
      print "    restart: unless-stopped"
      print "    # Chuyển tiếp TCP thuần (giữ nguyên mọi header) sang web ở mạng riêng của AI-CV, gọi bằng tên container"
      print "    command: [\"TCP-LISTEN:3000,fork,reuseaddr\", \"TCP:ai-cv-web-1:3000\"]"
      print "    depends_on: [web]"
      print "    read_only: true"
      print "    cap_drop: [ALL]"
      print "    security_opt: [\"no-new-privileges:true\"]"
      done = 1; next }
    { print }' "$1" > "$2"
}

# Các dòng "mạng|alias" của web ở mạng KHÁC mạng riêng của AI-CV mà web đang mang tên "web"
alias_leaks() {
  docker inspect -f '{{range $k, $v := .NetworkSettings.Networks}}{{$k}}|{{range $v.Aliases}}{{.}} {{end}}{{"\n"}}{{end}}' ai-cv-web-1 2>/dev/null |
    awk -F'|' '$1 != "" && $1 != "ai-cv_default" && (" " $2) ~ / web /'
}

fix_alias_leak() {
  local lines net c als clash ov="deploy/generated/compose.proxy.yml" ts
  lines=$(alias_leaks || true)
  if [[ -z "$lines" ]]; then ok "Web AI-CV không mang tên DNS 'web' trên mạng của dự án khác"; return 0; fi
  while IFS='|' read -r net _; do
    [[ -n "$net" ]] || continue
    clash=""
    for c in $(docker ps --filter "network=$net" --format '{{.Names}}' 2>/dev/null | grep -v '^ai-cv-' || true); do
      als=$(docker inspect -f "{{range (index .NetworkSettings.Networks \"$net\").Aliases}}{{.}} {{end}}" "$c" 2>/dev/null || true)
      [[ " $als " == *" web "* ]] && clash+="$c "
    done
    if [[ -n "$clash" ]]; then
      bad "Web AI-CV đang mang tên DNS ${c_b}web${c_0} trên mạng ${c_b}$net${c_0}, trùng với ${c_b}${clash% }${c_0}."
      say "  Proxy gọi ${c_b}web:<cổng>${c_0} sẽ lúc vào dự án đó, lúc vào AI-CV - đúng triệu chứng domain của dự án kia thi thoảng hiện AI-CV."
    else
      warn "Web AI-CV mang tên DNS 'web' trên mạng $net của dự án khác. Chưa trùng, nhưng dự án đó thêm service tên web là sẽ trùng."
    fi
    if [[ -f "$ov" && "$(grep -c '^  web:$' "$ov")" == 1 ]] && ! grep -q 'ai-cv-link' "$ov"; then
      say "  Cách sửa: chỉ cho container chuyển tiếp ${c_b}ai-cv-link${c_0} (tên riêng) vào mạng $net, web ở lại mạng riêng. Web khởi động lại vài giây."
      if ask_yn "Sửa ngay (có sao lưu, lỗi thì tự khôi phục)?" y; then
        ts=$(date +%s)
        if ! docker pull -q "$LINK_IMAGE" >/dev/null 2>&1; then
          bad "Không tải được ảnh $LINK_IMAGE (kiểm tra mạng của VPS). Chưa sửa gì."; continue; fi
        cp "$ov" "backups/compose.proxy-$ts.yml.bak"
        migrate_overlay "backups/compose.proxy-$ts.yml.bak" "$ov"
        if docker compose config -q >/dev/null 2>&1 && docker compose up -d >/dev/null 2>&1; then
          ok "Đã chuyển. Web AI-CV không còn tên 'web' trên mạng $net (bản cũ: backups/compose.proxy-$ts.yml.bak)"; FIXED=1
        else
          cp "backups/compose.proxy-$ts.yml.bak" "$ov"; docker compose up -d >/dev/null 2>&1 || true
          bad "Không áp dụng được - đã khôi phục cấu hình cũ. Xem: cd $APP_DIR && docker compose config"
        fi
      fi
    else
      say "  Không tự chuyển cấu hình được (không phải bản do install.sh tạo). Tạm thời gỡ tên 'web' khỏi mạng đó:"
      say "    docker network disconnect $net ai-cv-web-1 && docker network connect --alias ai-cv-web $net ai-cv-web-1"
      say "  Việc này mất khi container web được tạo lại; chạy lại install.sh (chọn 2 hoặc 3) để cấu hình bền vững."
      if ask_yn "Gỡ tạm ngay?" y; then
        if docker network disconnect "$net" ai-cv-web-1 && docker network connect --alias ai-cv-web "$net" ai-cv-web-1; then
          ok "Đã gỡ tên 'web' khỏi mạng $net"; FIXED=1; else bad "Không gỡ được. Chạy tay hai lệnh trên."; fi
      fi
    fi
  done <<<"$lines"
}
fix_alias_leak

# ---- 2. Ai đang giữ cổng 80/443
for p in 80 443; do
  line=$(ss -ltnpH "sport = :$p" 2>/dev/null | head -n1)
  if [[ -z "$line" ]]; then say "  Cổng $p: trống"; else
    proc=$(sed -n 's/.*users:(("\([^"]*\)".*/\1/p' <<<"$line")
    [[ "$proc" == docker-proxy* ]] && proc="docker:$(docker ps --filter "publish=$p" --format '{{.Names}}' | head -n1)"
    say "  Cổng $p: ${c_b}${proc:-không rõ}${c_0}"
  fi
done

# ---- 3. Qua proxy trên máy
check_local_proxy
if is_aicv "$LOCAL443"; then ok "Proxy trên máy chuyển https://$DOMAIN → AI-CV"
elif [[ -n "$LOCAL443" ]]; then bad "Proxy trên máy trả https://$DOMAIN về ${c_b}dự án khác${c_0} (không phải AI-CV)"
  say "  Trang nhận được: $(grep -oiE '<title>[^<]*' <<<"$LOCAL443" | head -n1 | sed 's/<title>//I' || true)$(head -c 120 <<<"$LOCAL443" | tr '\n' ' ' | grep -v '<' || true)"
else say "  Cổng 443 trên máy không trả lời cho $DOMAIN"; fi

# ---- 4. Từ Internet (DNS thật)
# mktemp (không dùng tên đoán trước /tmp/...$$ - chạy bằng root, tránh bị symlink ghi đè file khác)
PUB_TMP=$(mktemp)
PUB_HDR=$(curl -s --noproxy '*' --max-time 15 -D - -o "$PUB_TMP" "https://$DOMAIN/api/health" 2>/dev/null || true)
PUB=$(cat "$PUB_TMP" 2>/dev/null || true); rm -f "$PUB_TMP"
VIA_CF=0; grep -qi '^cf-ray:' <<<"$PUB_HDR" && VIA_CF=1
RESOLVED=$(getent ahostsv4 "$DOMAIN" | awk '{print $1}' | sort -u | tr '\n' ' ')
PUBLIC_IP=$(curl -fsS4 --max-time 5 https://api.ipify.org 2>/dev/null || true)
say "  DNS $DOMAIN → ${RESOLVED:-không phân giải được}$([[ $VIA_CF == 1 ]] && echo ' (qua Cloudflare)') · IP VPS: ${PUBLIC_IP:-?}"
if is_aicv "$PUB"; then
  ok "Từ Internet: https://$DOMAIN đã vào ${c_b}AI-CV${c_0}."
  say "  Nếu trình duyệt vẫn ra trang cũ: xoá cache (Ctrl+Shift+R) hoặc thử cửa sổ ẩn danh. Cloudflare: Caching › Purge Everything."
  exit 0
fi
bad "Từ Internet: https://$DOMAIN chưa vào AI-CV."

# ======================================================================= Sửa
title "Nguyên nhân và cách sửa"

# ---- Cloudflare Tunnel cũ đang giữ domain
CFD_HOST=$(pgrep -a cloudflared 2>/dev/null | head -n1 || true)
CFD_CTR=$(docker ps --format '{{.Names}} {{.Image}}' 2>/dev/null | awk '$2 ~ /cloudflared/ && $1 !~ /^ai-cv-/ {print $1}' | head -n1)
fix_tunnel_hint() {
  warn "VPS có Cloudflare Tunnel ${c_b}${CFD_CTR:-cloudflared (chạy trên máy)}${c_0} (của dự án khác)."
  say "  Chỉ liên quan nếu trong Cloudflare › DNS, bản ghi ${c_b}$DOMAIN${c_0} có loại ${c_b}Tunnel${c_0} (hoặc CNAME …cfargotunnel.com)."
  say "  Nếu là bản ghi ${c_b}A → ${PUBLIC_IP:-IP VPS}${c_0} thì bỏ qua phần này (trả lời n)."
  say "  Nếu là Tunnel: Zero Trust › Networks › Tunnels › (tunnel đó) › Public Hostname › $DOMAIN › Edit:"
  if [[ -n "$CFD_CTR" ]]; then
    local mode; mode=$(docker inspect -f '{{.HostConfig.NetworkMode}}' "$CFD_CTR" 2>/dev/null)
    if [[ "$mode" == host ]]; then
      say "    Service: ${c_b}HTTP${c_0} · ${c_b}localhost:$WEB_PORT${c_0}"
    else
      say "    Service: ${c_b}HTTP${c_0} · ${c_b}ai-cv-web-1:3000${c_0}  (cần nối tunnel vào mạng AI-CV - script làm được ngay)"
      if ask_yn "Bản ghi là Tunnel - nối container $CFD_CTR vào mạng Docker của AI-CV (không ảnh hưởng dự án đó)?" n; then
        local net; net=$(docker inspect -f '{{range $k, $v := .NetworkSettings.Networks}}{{$k}} {{end}}' ai-cv-web-1 | tr ' ' '\n' | grep -m1 '_default$')
        if docker network connect "$net" "$CFD_CTR" 2>/dev/null || docker network inspect -f '{{range .Containers}}{{.Name}} {{end}}' "$net" | grep -qw "$CFD_CTR"; then
          ok "Đã nối $CFD_CTR vào mạng $net. Trong Cloudflare đặt Service = HTTP · ai-cv-web-1:3000"
        else warn "Không nối được. Chạy tay: docker network connect $net $CFD_CTR"; fi
      fi
    fi
  else
    say "    Service: ${c_b}HTTP${c_0} · ${c_b}localhost:$WEB_PORT${c_0}"
    for f in /etc/cloudflared/config.yml /etc/cloudflared/config.yaml /root/.cloudflared/config.yml; do
      [[ -f "$f" ]] && grep -q "$DOMAIN" "$f" && say "    Hoặc sửa file ${c_b}$f${c_0}: dòng service của hostname $DOMAIN → http://localhost:$WEB_PORT, rồi: systemctl restart cloudflared"
    done
  fi
  say "  Lưu xong đợi ~30 giây rồi mở lại https://$DOMAIN"
}

if is_aicv "$LOCAL443" || [[ "$PROXY_KIND" == existing-tunnel ]]; then
  # Proxy trên máy đã đúng mà Internet vẫn sai → DNS/Cloudflare chưa đi vào máy này
  if [[ -n "$CFD_HOST$CFD_CTR" && ( $VIA_CF == 1 || "$PROXY_KIND" == existing-tunnel ) ]]; then
    fix_tunnel_hint
  elif [[ -n "$PUBLIC_IP" && " $RESOLVED " != *" $PUBLIC_IP "* && $VIA_CF == 0 ]]; then
    warn "DNS của $DOMAIN chưa trỏ về VPS này. Tạo bản ghi A: $DOMAIN → $PUBLIC_IP."
  else
    warn "Proxy trên máy đã đúng. Kiểm tra DNS/Cloudflare của $DOMAIN (bản ghi A → $PUBLIC_IP, không có CNAME tới tunnel cũ)."
  fi
  exit 1
fi

# Kiểm tra cấu hình Nginx; nếu lỗi thì thử các sửa đã biết cho site AI-CV ($1), không được thì khôi phục.
nginx_test_fix() {
  local f="$1" bak out
  bak="backups/nginx-ai-cv-$(date +%s).bak"; cp "$f" "$bak"
  sed -i '/^  return 0$/d' "$f"   # dòng thừa do bản install.sh cũ
  out=$(nginx -t 2>&1) && return 0
  # Nginx < 1.25.1 (Ubuntu 22.04/24.04) chưa có "http2 on;"
  sed -i 's/^    http2 on;$//; s/listen 443 ssl;/listen 443 ssl http2;/; s/listen \[::\]:443 ssl;/listen [::]:443 ssl http2;/' "$f"
  out=$(nginx -t 2>&1) && { ok "Đã chuyển cú pháp http2 cho Nginx $(nginx -v 2>&1 | grep -oE '[0-9]+\.[0-9]+\.[0-9]+' | head -n1)"; return 0; }
  # Máy tắt IPv6
  sed -i '/listen \[::\]/d' "$f"
  out=$(nginx -t 2>&1) && { ok "Đã bỏ dòng nghe IPv6 (máy không bật IPv6)"; return 0; }
  cp "$bak" "$f"
  bad "nginx -t báo lỗi:"; printf '%s\n' "$out" | sed 's/^/    /'
  return 1
}

# ---- Nginx trên máy
fix_nginx() {
  local ours dump files f
  ours=$(ls /etc/nginx/sites-available/ai-cv-"$DOMAIN".conf /etc/nginx/conf.d/ai-cv-"$DOMAIN".conf 2>/dev/null | head -n1)
  if [[ -z "$ours" ]]; then
    bad "Nginx chưa có site cho $DOMAIN. Chạy lại: sudo bash $APP_DIR/deploy/install.sh (chọn lựa chọn 2 hoặc 3)."; return
  fi
  # Nginx giữ cổng có phải Nginx của máy không (hay Nginx trong container dùng network host)
  local pid ctr
  pid=$(ss -ltnpH "sport = :443" 2>/dev/null | grep -oE 'pid=[0-9]+' | head -n1 | cut -d= -f2)
  if [[ -n "$pid" ]] && grep -qE 'docker|containerd|kubepods' "/proc/$pid/cgroup" 2>/dev/null; then
    ctr=$(docker ps -q 2>/dev/null | xargs -r docker inspect -f '{{.State.Pid}} {{.Name}}' 2>/dev/null | while read -r p n; do
      if [[ "$p" == "$pid" ]] || grep -qw "$p" <<<"$(ps -o ppid= -p "$pid" 2>/dev/null)"; then echo "${n#/}"; fi; done | head -n1)
    bad "Nginx đang giữ cổng 443 chạy ${c_b}trong container ${ctr:-Docker}${c_0} (network host), không phải Nginx của máy - file cấu hình AI-CV trong /etc/nginx không có tác dụng."
    say "  Cách sửa: thêm vào cấu hình Nginx của container đó một server cho $DOMAIN → proxy_pass http://127.0.0.1:$WEB_PORT;"
    say "  (mẫu: $ours), hoặc chạy lại install.sh chọn lựa chọn 1 - Cloudflare Tunnel riêng cho AI-CV."
    return
  fi
  local dump; dump=$(nginx -T 2>/dev/null)
  local real; real=$(readlink -f "$ours")
  # Site AI-CV có thực sự được Nginx nạp không
  local loaded=0 cf
  while read -r cf; do [[ "$(readlink -f "$cf")" == "$real" ]] && loaded=1; done < <(sed -n 's/^# configuration file \(.*\):$/\1/p' <<<"$dump")
  if [[ $loaded == 0 ]]; then
    bad "Nginx ${c_b}không nạp${c_0} file $ours (site chưa được bật)."
    local target=""
    if grep -qE 'include[[:space:]]+/etc/nginx/sites-enabled/' <<<"$dump"; then target="/etc/nginx/sites-enabled/ai-cv-$DOMAIN.conf"
    elif grep -qE 'include[[:space:]]+/etc/nginx/conf\.d/' <<<"$dump"; then target="/etc/nginx/conf.d/ai-cv-$DOMAIN.conf"; fi
    if [[ -n "$target" ]] && ask_yn "Bật site AI-CV bằng liên kết $target?" y; then
      ln -sf "$real" "$target"
      if nginx_test_fix "$real"; then systemctl reload nginx 2>/dev/null || nginx -s reload; ok "Đã bật site AI-CV trong Nginx"; FIXED=1; dump=$(nginx -T 2>/dev/null)
      else rm -f "$target"; bad "Nginx báo lỗi (xem dòng trên) - đã gỡ lại liên kết, Nginx giữ nguyên."; return; fi
    elif [[ -z "$target" ]]; then
      say "  Thêm dòng ${c_b}include $real;${c_0} vào khối http {} trong /etc/nginx/nginx.conf rồi: nginx -t && systemctl reload nginx"; return
    fi
  fi
  # Site cũ nghe theo IP cụ thể (VD listen 103.x.x.x:443) thì Nginx bỏ qua site nghe *:443 cho IP đó
  local ips; ips=$(awk '/^# configuration file /{f=$4} {print f" "$0}' <<<"$dump" | grep -vF "ai-cv-$DOMAIN.conf" \
    | grep -oE 'listen[[:space:]]+\[?[0-9a-fA-F.:]+\]?:(443|80)\b' | awk '{print $2}' | grep -vE '^(0\.0\.0\.0|\[::\]):' | sort -u)
  if [[ -n "$ips" ]] && ! grep -qF "$(head -n1 <<<"$ips")" "$real"; then
    bad "Site khác nghe theo IP cụ thể ($(tr '\n' ' ' <<<"$ips")) - Nginx sẽ không dùng site AI-CV cho các IP đó."
    if ask_yn "Thêm các địa chỉ này vào site AI-CV?" y; then
      cp "$real" "backups/nginx-ai-cv-$(date +%s).bak"
      local a l80="" l443=""
      for a in $ips; do
        if [[ "$a" == *:443 ]]; then l443+="    listen $a ssl;\n"; else l80+="    listen $a;\n"; fi
      done
      perl -0pi -e "s/(server \{\n(?:(?!server \{).)*?listen 80;\n)/\$1${l80}/s; s/(listen 443 ssl[^;]*;\n)/\$1${l443}/" "$real"
      if nginx_test_fix "$real"; then systemctl reload nginx 2>/dev/null || nginx -s reload; ok "Đã thêm."; FIXED=1
      else cp "$(ls -t backups/nginx-ai-cv-*.bak | head -n1)" "$real"; bad "Nginx báo lỗi - đã khôi phục."; fi
    fi
  fi
  # File khác (không phải của AI-CV) cũng khai báo server_name $DOMAIN → tranh domain với AI-CV
  files=$(awk -v d="$DOMAIN" '
    /^# configuration file / { f=$4; sub(/:$/, "", f) }
    { line=$0; sub(/#.*/, "", line)
      while (match(line, /(^|[[:space:];{])server_name[[:space:]][^;]*/)) {
        names=substr(line, RSTART, RLENGTH); line=substr(line, RSTART+RLENGTH)
        n=split(names, a, /[[:space:];{]+/); for (i=1;i<=n;i++) if (a[i]==d) print f
      } }
  ' <<<"$dump" | sort -u | while read -r f; do [[ "$(readlink -f "$f")" != "$(readlink -f "$ours")" ]] && echo "$f"; done)
  if [[ -n "$files" ]]; then
    bad "Site khác cũng khai báo ${c_b}$DOMAIN${c_0} - Nginx ưu tiên site đó (n8n):"
    for f in $files; do say "    $f"; grep -noE "server_name[^;]*" "$f" | grep -F "$DOMAIN" | head -n3 | sed 's/^/      dòng /'; done
    say "  Gỡ $DOMAIN khỏi các site đó thì domain về AI-CV. Dự án cũ vẫn chạy bằng domain khác của nó (nếu nó chỉ có mỗi $DOMAIN thì cần gán domain mới cho nó)."
    if ask_yn "Gỡ $DOMAIN khỏi các file trên (có sao lưu, lỗi thì tự khôi phục)?" y; then
      local ts; ts=$(date +%s); export D="$DOMAIN"
      for f in $files; do
        cp "$f" "backups/nginx-$(basename "$f")-$ts.bak"
        # Bỏ đúng tên miền; nếu server_name chỉ còn trống thì đặt "_" để file vẫn hợp lệ
        perl -0pi -e 's/(server_name\s[^;]*;)/my $x=$1; $x=~s{(?<=\s)\Q$ENV{D}\E(?=[\s;])}{}g; $x=~s{server_name\s*;}{server_name _;}; $x/ge' "$(readlink -f "$f")"
      done
      if nginx -t >/dev/null 2>&1; then
        systemctl reload nginx 2>/dev/null || nginx -s reload
        ok "Đã gỡ $DOMAIN khỏi site cũ. Bản sao lưu: $APP_DIR/backups/nginx-*-$ts.bak"; FIXED=1
      else
        for f in $files; do cp "backups/nginx-$(basename "$f")-$ts.bak" "$f"; done
        bad "Nginx báo lỗi sau khi sửa - đã khôi phục nguyên trạng."; nginx -t
      fi
    fi
  fi
  [[ -z "$files" ]] && ok "Không site Nginx nào khác tranh $DOMAIN."
  # Site AI-CV chưa có HTTPS (Let's Encrypt chưa cấp được) → https rơi vào site mặc định (n8n)
  if ! grep -qE 'listen[^;]*443' "$ours"; then
    bad "Site AI-CV chưa có HTTPS (chứng chỉ chưa được cấp) - https://$DOMAIN đang rơi vào site mặc định."
    if [[ $VIA_CF == 1 ]]; then
      warn "$DOMAIN đang bật đám mây cam Cloudflare. Hoặc tắt (đám mây xám) rồi cấp Let's Encrypt, hoặc chạy lại install.sh chọn lựa chọn 2 (Origin Certificate)."
    fi
    if ask_yn "Cấp chứng chỉ Let's Encrypt cho $DOMAIN ngay?" y; then
      command -v certbot >/dev/null || apt-get install -y -qq certbot python3-certbot-nginx >/dev/null
      local mail=""; [[ $AUTO_YES == 1 ]] || read -r -p "Email nhận thông báo SSL [admin@$DOMAIN]: " mail </dev/tty
      if certbot --nginx -d "$DOMAIN" -m "${mail:-admin@$DOMAIN}" --agree-tos --redirect -n; then ok "Đã cấp SSL"; FIXED=1
      else bad "Certbot lỗi. Kiểm tra: bản ghi A $DOMAIN → ${PUBLIC_IP:-IP VPS} (đám mây xám), cổng 80 mở trên firewall."; fi
    fi
  fi
}

# ---- Caddy trên máy
fix_caddy() {
  local cf=/etc/caddy/Caddyfile
  if ! grep -q "^# >>> ai-cv $DOMAIN" "$cf" 2>/dev/null; then
    bad "Caddyfile chưa có khối AI-CV cho $DOMAIN. Chạy lại: sudo bash $APP_DIR/deploy/install.sh"; return; fi
  local other; other=$(sed "/^# >>> ai-cv $DOMAIN/,/^# <<< ai-cv $DOMAIN/d" "$cf" | grep -nE "(^|[ ,])(https?://)?${DOMAIN//./\\.}([ ,:{]|$)" || true)
  if [[ -n "$other" ]]; then
    bad "Caddyfile còn khối khác dùng $DOMAIN (của n8n):"; say "$other"
    say "  Sửa $cf: xoá $DOMAIN khỏi khối đó, rồi: systemctl reload caddy"
  fi
}

# ---- Traefik / proxy trong Docker
fix_docker_proxy() {
  local ctr="$1" c
  if [[ ! -f deploy/generated/compose.proxy.yml ]]; then
    bad "AI-CV chưa được nối vào proxy $ctr. Chạy lại: sudo bash $APP_DIR/deploy/install.sh (lựa chọn 2 hoặc 3)."; return; fi
  for c in $(docker ps --format '{{.Names}}' | grep -v '^ai-cv-'); do
    if docker inspect -f '{{range $k, $v := .Config.Labels}}{{$k}}={{$v}}{{"\n"}}{{end}}' "$c" | grep -E 'rule=' | grep -q "\`$DOMAIN\`"; then
      bad "Container ${c_b}$c${c_0} cũng nhận $DOMAIN qua label Traefik:"
      docker inspect -f '{{range $k, $v := .Config.Labels}}{{$k}}={{$v}}{{"\n"}}{{end}}' "$c" | grep -E 'rule=' | grep "\`$DOMAIN\`" | sed 's/^/    /'
      say "  Sửa file docker-compose/.env của dự án đó (VD n8n: SUBDOMAIN/DOMAIN_NAME) sang domain khác, rồi docker compose up -d trong thư mục dự án đó."
    fi
  done
  if [[ "$(env_get COMPOSE_FILE)" != *compose.proxy.yml* ]]; then
    warn "COMPOSE_FILE trong .env không có deploy/generated/compose.proxy.yml - chạy lại install.sh."; fi
  # Nhãn nằm ở ai-cv-link (bản mới) hoặc ai-cv-web-1 (bản cũ)
  if ! docker inspect -f '{{json .Config.Labels}}' ai-cv-link ai-cv-web-1 2>/dev/null | grep -q "$DOMAIN"; then
    warn "Container AI-CV chưa có label cho $DOMAIN. Chạy: cd $APP_DIR && docker compose up -d"
    if ask_yn "Chạy ngay?" y; then docker compose up -d && FIXED=1; fi
  fi
}

owner443=$(ss -ltnpH "sport = :443" 2>/dev/null | sed -n 's/.*users:(("\([^"]*\)".*/\1/p' | head -n1)
owner80=$(ss -ltnpH "sport = :80" 2>/dev/null | sed -n 's/.*users:(("\([^"]*\)".*/\1/p' | head -n1)
owner="${owner443:-$owner80}"
case "$owner" in
  nginx*) fix_nginx ;;
  caddy*) fix_caddy ;;
  docker-proxy*) port=80; [[ -n "$owner443" ]] && port=443
    fix_docker_proxy "$(docker ps --filter "publish=$port" --format '{{.Names}}' | head -n1)" ;;
  "")
    if [[ -n "$CFD_HOST$CFD_CTR" ]]; then fix_tunnel_hint
    else bad "Không có chương trình nào nghe cổng 80/443. Chạy lại install.sh và chọn lựa chọn phù hợp."; fi ;;
  *) warn "Cổng 80/443 do ${c_b}$owner${c_0} giữ. Cấu hình nó chuyển $DOMAIN → http://127.0.0.1:$WEB_PORT." ;;
esac
# Ngoài proxy trên máy, tunnel cũ vẫn có thể giữ domain ở phía Cloudflare
if [[ "$owner" != "" && -n "$CFD_HOST$CFD_CTR" && $VIA_CF == 1 ]]; then say; fix_tunnel_hint; fi

if [[ $FIXED == 1 ]]; then
  title "Kiểm tra lại"
  sleep 2; check_local_proxy
  if is_aicv "$LOCAL443"; then ok "https://$DOMAIN trên máy đã vào AI-CV. Mở lại trình duyệt (Ctrl+Shift+R)."
  else warn "Vẫn chưa đúng. Chạy lại script này và gửi kết quả cho người hỗ trợ."; fi
fi
