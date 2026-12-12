#!/usr/bin/env bash
# =============================================================================
#  Cài AI-CV lên VPS từ máy của bạn qua SSH - một lệnh, một phiên SSH.
#
#    bash deploy/remote-install.sh deploy@187.127.124.21
#    bash deploy/remote-install.sh root@1.2.3.4 --yes          # bỏ câu xác nhận ở máy bạn
#    bash deploy/remote-install.sh deploy@1.2.3.4 --dry-run    # chỉ kiểm tra bộ cài, không SSH
#  Windows (PowerShell):  .\scripts\install-vps.cmd deploy@187.127.124.21
#
#  Biến môi trường: DEPLOY_HOST (user@host nếu không truyền tham số), DEPLOY_SSH_PORT (mặc định 22)
#
#  Việc script làm: gửi bộ cài (deploy/install.sh + deploy/preflight.sh) qua chính phiên SSH,
#  trên VPS: xin sudo → kiểm tra chỉ đọc (cổng 80/443, Docker, RAM, đĩa, dự án đang chạy) →
#  chạy install.sh. install.sh hỏi tại chỗ: GitHub username + token, domain, token Cloudflare
#  Tunnel (nếu dùng), email Google của chủ sở hữu. Không có bí mật nào đi qua dòng lệnh.
#  Chạy lại an toàn: bản cài cũ được giữ nguyên khoá mã hoá; dự án khác trên VPS không bị đụng tới.
# =============================================================================
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

c_red=$'\e[31m'; c_grn=$'\e[32m'; c_ylw=$'\e[33m'; c_blu=$'\e[36m'; c_b=$'\e[1m'; c_0=$'\e[0m'
say()  { printf '%s\n' "$*"; }
ok()   { printf '%s✓%s %s\n' "$c_grn" "$c_0" "$*"; }
warn() { printf '%s!%s %s\n' "$c_ylw" "$c_0" "$*"; }
die()  { printf '%s✗ %s%s\n' "$c_red" "$*" "$c_0" >&2; exit 1; }
title(){ printf '\n%s%s== %s ==%s\n' "$c_b" "$c_blu" "$*" "$c_0"; }
usage() { sed -n '3,16p' "$0" | sed 's/^# \{0,1\}//'; }

HOST="${DEPLOY_HOST:-}"
PORT="${DEPLOY_SSH_PORT:-22}"
ASSUME_YES=0
DRY_RUN=0
# Dòng lệnh Windows tối đa 32767 ký tự; chừa chỗ cho phần còn lại của lệnh ssh
MAX_PAYLOAD=24000

while [[ $# -gt 0 ]]; do
  case "$1" in
    -h|--help) usage; exit 0 ;;
    --yes|-y) ASSUME_YES=1 ;;
    --dry-run) DRY_RUN=1 ;;
    -*) die "Tham số không hiểu: $1 (xem: bash deploy/remote-install.sh --help)" ;;
    *) [[ -z "${HOST_ARG:-}" ]] || die "Chỉ nhận một máy chủ (user@host)."; HOST_ARG="$1"; HOST="$1" ;;
  esac
  shift
done

# Kiểm tra trước khi ghép vào lệnh ssh (chặn chèn tuỳ chọn ssh / lệnh)
[[ -n "$HOST" ]] || die "Thiếu máy chủ. Dùng: bash deploy/remote-install.sh user@host"
[[ "$HOST" =~ ^[A-Za-z0-9_][A-Za-z0-9_.@:-]*$ ]] || die "Máy chủ không hợp lệ: $HOST"
[[ "$PORT" =~ ^[0-9]{1,5}$ ]] || die "DEPLOY_SSH_PORT không hợp lệ: $PORT"

for c in tar gzip base64; do command -v "$c" >/dev/null || die "Máy bạn thiếu lệnh '$c' (Windows: chạy qua Git Bash)."; done

# ---------------------------------------------------------------- Đóng gói bộ cài
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
for f in install.sh preflight.sh; do
  [[ -f "deploy/$f" ]] || die "Thiếu deploy/$f - chạy script từ thư mục mã nguồn AI-CV."
  # Bỏ ký tự CR (file checkout kiểu Windows) - bash trên VPS không đọc được dòng kết thúc CRLF
  tr -d '\r' < "deploy/$f" > "$WORK/$f"
  bash -n "$WORK/$f" || die "deploy/$f có lỗi cú pháp - không gửi lên VPS."
done

# Chạy trên VPS. Không chứa bí mật; đặt trong gói để cùng đi qua phiên SSH.
cat > "$WORK/run.sh" <<'RUNSH'
#!/usr/bin/env bash
set -u
D="$(cd "$(dirname "$0")" && pwd)"
if [ "$(id -u)" -eq 0 ]; then SUDO=""; else
  command -v sudo >/dev/null 2>&1 || { echo "✗ Tài khoản $(id -un) không phải root và máy chưa có sudo. Đăng nhập bằng root hoặc cài sudo."; exit 10; }
  echo "Cài đặt cần quyền quản trị - nhập mật khẩu của tài khoản $(id -un) nếu được hỏi."
  sudo -v || { echo "✗ Tài khoản $(id -un) không dùng được sudo. Cấp quyền bằng root: usermod -aG sudo $(id -un)"; exit 10; }
  SUDO="sudo"
fi
$SUDO bash "$D/preflight.sh" || exit 11
echo
read -r -p "Tiếp tục cài AI-CV? [Y/n]: " a </dev/tty
case "${a:-Y}" in [Yy]*|[Cc]*) ;; *) echo "Đã dừng - chưa thay đổi gì trên VPS."; exit 12 ;; esac
$SUDO bash "$D/install.sh"
RUNSH

PAYLOAD="$(tar -czf - -C "$WORK" run.sh install.sh preflight.sh | base64 | tr -d '\n')"
[[ "$PAYLOAD" =~ ^[A-Za-z0-9+/=]+$ ]] || die "Đóng gói bộ cài thất bại."
(( ${#PAYLOAD} <= MAX_PAYLOAD )) || die "Bộ cài (${#PAYLOAD} ký tự) vượt giới hạn dòng lệnh SSH ($MAX_PAYLOAD). Rút gọn deploy/install.sh hoặc đổi sang gửi file bằng scp."

# Lệnh chạy trên VPS: giải nén vào thư mục tạm riêng, chạy, rồi xoá. Chỉ có ký tự base64 nên bọc nháy đơn an toàn
# (không có nháy đơn bên trong); bọc "bash -c" để chạy được với mọi shell đăng nhập (kể cả fish/csh).
INNER='d=$(mktemp -d /tmp/aicv-install.XXXXXX) || exit 1; echo "'"$PAYLOAD"'" | base64 -d | tar -xz --no-same-owner -C "$d" || { rm -rf "$d"; exit 1; }; bash "$d/run.sh"; s=$?; rm -rf "$d"; exit $s'
REMOTE_CMD="bash -c '$INNER'"

title "Cài AI-CV lên $HOST"
say "Bộ cài: install.sh + preflight.sh (${#PAYLOAD} ký tự sau khi nén) - gửi qua chính phiên SSH, không để lại file trên VPS."
if (( DRY_RUN )); then
  ok "Dry-run: bộ cài hợp lệ, không SSH. Bỏ --dry-run để cài thật."
  exit 0
fi

say
say "${c_b}Chuẩn bị sẵn trước khi chạy tiếp${c_0} (script sẽ hỏi từng thứ trên VPS):"
say "  1. GitHub username + ${c_b}token classic${c_0} quyền ${c_b}repo${c_0} (GitHub › Settings › Developer settings › Personal access tokens › Tokens (classic))"
say "  2. ${c_b}Domain${c_0} sẽ dùng cho web (VD sharejob.vn)"
say "  3. Nếu dùng Cloudflare Tunnel (khuyên dùng khi VPS đã chạy dự án khác): ${c_b}token tunnel${c_0}, hoặc để trống nếu đã có tunnel và sẽ thêm Public Hostname"
say "  4. ${c_b}Email Google${c_0} của chủ sở hữu (được làm Admin đầu tiên)"
say "  5. Mật khẩu SSH và mật khẩu ${c_b}sudo${c_0} của tài khoản trên VPS (nếu không dùng root)"
say "Script sẽ ${c_b}kiểm tra chỉ đọc trước${c_0} và cho bạn xem VPS đang chạy gì; chỉ cài sau khi bạn đồng ý, và không đụng tới dự án đang chạy."
say
if (( ! ASSUME_YES )); then
  [[ -t 0 ]] || die "Không có bàn phím để hỏi xác nhận. Thêm --yes nếu bạn chắc chắn."
  read -r -p "Kết nối $HOST (cổng $PORT) và bắt đầu? [Y/n]: " ans
  case "${ans:-Y}" in [Yy]*|[Cc]*) ;; *) die "Đã huỷ." ;; esac
fi

command -v ssh >/dev/null || die "Máy bạn chưa có ssh (Windows: dùng Git Bash hoặc bật OpenSSH Client)."
say "Đang kết nối... (nếu bị hỏi mật khẩu SSH, gõ rồi Enter - ký tự không hiện)"
say "Cài mới mất 5-15 phút (build). Đừng đóng cửa sổ; nếu rớt mạng, chạy lại cùng lệnh này (an toàn, không mất dữ liệu)."
echo
set +e
MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*' \
  ssh -t -p "$PORT" -o ServerAliveInterval=30 -o ServerAliveCountMax=20 -- "$HOST" "$REMOTE_CMD"
status=$?
set -e
echo
case $status in
  0) ;;
  255) die "Không SSH được vào $HOST (cổng $PORT). Kiểm tra IP, cổng, mật khẩu / khoá SSH." ;;
  10) die "Tài khoản trên VPS không dùng được sudo. Cấp quyền (bằng root): usermod -aG sudo <tài khoản>, hoặc chạy lại với root@..." ;;
  11) die "VPS chưa đủ điều kiện cài (xem các dòng ✗ ở bước kiểm tra phía trên). Xử lý rồi chạy lại." ;;
  12) say "Đã dừng theo yêu cầu của bạn - chưa thay đổi gì trên VPS."; exit 0 ;;
  *) die "Cài đặt dừng giữa chừng (mã $status). Đọc thông báo lỗi phía trên rồi chạy lại cùng lệnh - an toàn, giữ nguyên dữ liệu và khoá mã hoá đã tạo." ;;
esac

ok "Cài đặt hoàn tất."
say "Việc còn lại: ${c_b}trỏ domain${c_0} (Cloudflare Tunnel: thêm Public Hostname; trỏ thẳng IP: bản ghi A) rồi mở link đăng nhập lần đầu mà script vừa in."
say "Lưu ý: sao lưu ${c_b}/opt/ai-cv/.env${c_0} ra nơi an toàn (chứa khoá mã hoá dữ liệu ứng viên)."
say "Cập nhật phiên bản sau này: ${c_b}bash scripts/release.sh --minor --deploy $HOST${c_0} hoặc ${c_b}bash deploy/remote-update.sh $HOST${c_0}"
