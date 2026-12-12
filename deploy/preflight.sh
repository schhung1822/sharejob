#!/usr/bin/env bash
# =============================================================================
#  AI-CV - kiểm tra VPS trước khi cài (CHỈ ĐỌC, không thay đổi gì trên máy).
#  Dùng khi VPS đã chạy dự án khác: cho biết ai đang giữ cổng 80/443, có Docker /
#  cloudflared chưa, còn bao nhiêu RAM / đĩa, và nên chọn cách dùng domain nào.
#
#  Chạy:  sudo bash deploy/preflight.sh
#  Thoát mã 0 = có thể cài (kèm cảnh báo nếu có), mã 1 = có điều kiện chặn.
#  (deploy/remote-install.sh tự chạy script này trước khi cài.)
# =============================================================================
set -uo pipefail

c_red=$'\e[31m'; c_grn=$'\e[32m'; c_ylw=$'\e[33m'; c_blu=$'\e[36m'; c_b=$'\e[1m'; c_0=$'\e[0m'
say()  { printf '%s\n' "$*"; }
ok()   { printf '%s✓%s %s\n' "$c_grn" "$c_0" "$*"; }
warn() { printf '%s!%s %s\n' "$c_ylw" "$c_0" "$*"; }
bad()  { printf '%s✗%s %s\n' "$c_red" "$c_0" "$*"; }
title(){ printf '\n%s%s== %s ==%s\n' "$c_b" "$c_blu" "$*" "$c_0"; }

BLOCK=0
APP_DIR="${APP_DIR:-/opt/ai-cv}"
[[ "$APP_DIR" =~ ^/[A-Za-z0-9_./-]+$ ]] || APP_DIR="/opt/ai-cv"

[[ $EUID -eq 0 ]] || { bad "Chạy bằng quyền root (cần để xem chương trình nào đang giữ cổng): sudo bash $0"; exit 1; }

# Chương trình đang giữ cổng (rỗng = cổng trống). Container của chính AI-CV coi như trống.
port_owner() {
  local port="$1" line proc name
  line=$(ss -ltnpH "sport = :$port" 2>/dev/null | sed -n '1p')
  [[ -z "$line" ]] && return 0
  proc=$(sed -n 's/.*users:(("\([^"]*\)".*/\1/p' <<<"$line")
  if [[ "$proc" == docker-proxy* || -z "$proc" ]]; then
    name=$(docker ps --filter "publish=$port" --format '{{.Names}}' 2>/dev/null | sed -n '1p')
    [[ "$name" == ai-cv-* ]] && return 0
    echo "docker:${name:-không rõ}"
  else
    echo "$proc"
  fi
}

# ---------------------------------------------------------------- Hệ thống
title "Máy chủ"
[[ -r /etc/os-release ]] && . /etc/os-release
say "  Hệ điều hành: ${PRETTY_NAME:-không rõ}"
if command -v apt-get >/dev/null; then ok "Có apt (Ubuntu/Debian) - script cài đặt hỗ trợ"; else
  bad "Không có apt-get - script cài đặt chỉ hỗ trợ Ubuntu/Debian."; BLOCK=1; fi

cores=$(nproc 2>/dev/null || echo "?")
mem_total=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)
mem_avail=$(awk '/MemAvailable/ {print int($2/1024)}' /proc/meminfo)
[[ -n "$mem_avail" ]] || mem_avail=$(awk '/MemFree/ {print int($2/1024)}' /proc/meminfo)
mem_avail="${mem_avail:-$mem_total}"
swap_total=$(awk '/SwapTotal/ {print int($2/1024)}' /proc/meminfo)
say "  CPU: $cores nhân · RAM: ${mem_total}MB (còn trống ${mem_avail}MB) · swap: ${swap_total}MB"
if (( mem_total < 3500 && swap_total == 0 )); then
  warn "RAM dưới 3.5GB và chưa có swap - cài đặt sẽ tạo file swap 4GB (/swapfile) để lúc build không hết bộ nhớ."
fi
if (( mem_avail < 1500 )); then
  warn "RAM còn trống chỉ ${mem_avail}MB - lúc build (5-15 phút) dự án đang chạy trên VPS có thể chậm. Nên cài lúc ít người dùng."
fi

probe="$APP_DIR"; [[ -d "$probe" ]] || probe="$(dirname "$APP_DIR")"; [[ -d "$probe" ]] || probe="/"
disk_free_gb=$(df -Pk "$probe" 2>/dev/null | awk 'NR==2 {print int($4/1024/1024)}')
disk_free_gb="${disk_free_gb:-0}"
say "  Đĩa trống tại $probe: ${disk_free_gb}GB"
if (( disk_free_gb < 6 )); then bad "Đĩa trống dưới 6GB - không đủ để build (cần khoảng 6-10GB cho ảnh Docker + dữ liệu)."; BLOCK=1
elif (( disk_free_gb < 12 )); then warn "Đĩa trống dưới 12GB - đủ để cài nhưng sẽ chật khi cập nhật nhiều lần."; fi

# ---------------------------------------------------------------- Docker và dự án đang chạy
title "Docker và dự án đang chạy"
HAS_DOCKER=""
if command -v docker >/dev/null && docker info >/dev/null 2>&1; then
  HAS_DOCKER=1
  ok "Docker $(docker --version | awk '{print $3}' | tr -d ,)"
  if docker compose version >/dev/null 2>&1; then ok "Docker Compose $(docker compose version --short)"; else
    warn "Chưa có plugin docker compose - script cài đặt sẽ cài lại Docker (bản có compose)."; fi
  running=$(docker ps --format '  - {{.Names}} ({{.Image}}) {{.Ports}}' 2>/dev/null | grep -v '^  - ai-cv-' || true)
  if [[ -n "$running" ]]; then
    say "  Container đang chạy (AI-CV sẽ KHÔNG đụng vào các container này):"
    say "$running"
  else
    say "  Chưa có container nào đang chạy."
  fi
else
  warn "Chưa có Docker - script cài đặt sẽ cài Docker (get.docker.com). Dự án hiện có không chạy bằng Docker sẽ không bị ảnh hưởng."
fi

# ---------------------------------------------------------------- Cổng và proxy
title "Cổng 80/443 và proxy"
OWNER80=$(port_owner 80); OWNER443=$(port_owner 443)
say "  Cổng 80:  ${OWNER80:-trống}"
say "  Cổng 443: ${OWNER443:-trống}"

CF_RUNNING=""
if pgrep -x cloudflared >/dev/null 2>&1 || systemctl is-active --quiet cloudflared 2>/dev/null; then CF_RUNNING="trên máy"; fi
if [[ -n "$HAS_DOCKER" ]] && docker ps --format '{{.Image}}' 2>/dev/null | grep -qi 'cloudflared'; then CF_RUNNING="trong Docker"; fi
if [[ -n "$CF_RUNNING" ]]; then ok "Đã có cloudflared đang chạy ($CF_RUNNING)"; fi

PUBLIC_IP=$(curl -fsS4 --max-time 5 https://api.ipify.org 2>/dev/null || true)
say "  IP công khai của VPS: ${PUBLIC_IP:-không xác định}"

# ---------------------------------------------------------------- Mạng và bản cài cũ
title "Mạng và bản cài sẵn"
if curl -fsS --max-time 10 -o /dev/null https://api.github.com 2>/dev/null; then ok "Kết nối được GitHub"; else
  bad "Không kết nối được api.github.com từ VPS - kiểm tra mạng / DNS / tường lửa đi ra."; BLOCK=1; fi
if [[ -f "$APP_DIR/.env" ]]; then
  warn "Đã có bản cài tại $APP_DIR - cài đặt sẽ cập nhật và GIỮ NGUYÊN khoá mã hoá trong .env hiện có."
else
  ok "Chưa có AI-CV tại $APP_DIR - cài mới"
fi
ai_ctr=$([[ -n "$HAS_DOCKER" ]] && docker ps -a --format '{{.Names}}' 2>/dev/null | grep -c '^ai-cv-' || true)
[[ "${ai_ctr:-0}" -gt 0 ]] && say "  Có ${ai_ctr} container ai-cv-* từ lần cài trước."

# ---------------------------------------------------------------- Khuyến nghị
title "Nên chọn cách dùng domain nào"
if [[ -n "$OWNER80$OWNER443" ]]; then
  say "  VPS đang có chương trình giữ cổng 80/443 (${c_b}${OWNER443:-$OWNER80}${c_0})."
  say "  ${c_b}Khuyên chọn 1) Cloudflare Tunnel${c_0}: không chạm vào cổng 80/443, không sửa cấu hình proxy hiện có."
  if [[ -n "$CF_RUNNING" ]]; then
    say "  Vì đã có cloudflared: ở ô token chỉ cần ${c_b}để trống${c_0}, rồi thêm Public Hostname cho domain mới vào tunnel đó (Service http://localhost:<cổng web>)."
  fi
  case "${OWNER443:-$OWNER80}" in
    nginx*|caddy*|docker:*) say "  Chọn 2) hoặc 3) cũng được: script sẽ thêm riêng 1 site cho domain mới vào ${OWNER443:-$OWNER80} (có sao lưu, tự khôi phục nếu lỗi, site khác giữ nguyên)." ;;
    *) say "  Không chọn 2/3 với chương trình này: script không biết tự cấu hình nó, sẽ chỉ in hướng dẫn để bạn tự thêm." ;;
  esac
else
  say "  Cổng 80/443 đang trống."
  say "  ${c_b}1) Cloudflare Tunnel${c_0} - dễ nhất, không mở cổng, domain nằm ở Cloudflare."
  say "  ${c_b}3) Trỏ domain về IP ${PUBLIC_IP:-VPS}${c_0} - SSL Let's Encrypt tự động, nếu domain chưa dùng Cloudflare."
fi

title "Việc cài đặt sẽ làm (và không làm)"
todo="cài gói apt (ca-certificates curl git openssl jq iproute2)"
[[ -z "$HAS_DOCKER" ]] && todo+=", cài Docker"
(( mem_total < 3500 && swap_total == 0 )) && todo+=", tạo swap 4GB"
todo+=", tải mã nguồn vào $APP_DIR, chạy các container ai-cv-* (web chỉ nghe ở 127.0.0.1)"
say "  Sẽ làm:    $todo."
say "  Không làm: dừng / sửa / xoá chương trình đang chạy, đổi cổng của chúng, chiếm cổng 80/443 khi đã có người dùng."

echo
if (( BLOCK )); then bad "Có điều kiện chặn (dòng ✗ phía trên). Xử lý rồi chạy lại."; exit 1; fi
ok "Kiểm tra xong - có thể cài."
exit 0
