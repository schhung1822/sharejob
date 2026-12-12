#!/usr/bin/env bash
# =============================================================================
#  Cập nhật VPS từ máy của bạn bằng SSH (chạy deploy/update.sh trên máy chủ).
#
#    bash deploy/remote-update.sh root@1.2.3.4              # tag semver ổn định mới nhất
#    bash deploy/remote-update.sh root@1.2.3.4 v1.2.0       # đúng tag (tag cũ hơn = quay lại bản cũ)
#    DEPLOY_HOST=root@1.2.3.4 bash deploy/remote-update.sh  # đặt máy chủ bằng biến môi trường
#
#  Biến môi trường (đều tuỳ chọn):
#    DEPLOY_HOST      user@host (nếu không truyền tham số)
#    DEPLOY_DIR       thư mục cài trên VPS             (mặc định /opt/ai-cv)
#    DEPLOY_SSH_PORT  cổng SSH                         (mặc định 22)
#    DEPLOY_URL       địa chỉ web, VD https://sharejob.vn - nếu có, script kiểm tra /api/health sau khi cập nhật
#    DEPLOY_REMOTE    remote git để kiểm tra tag đã có trên GitHub (mặc định sharejob)
#
#  Điều kiện: VPS đã cài bằng deploy/install.sh; máy bạn SSH vào được (khoá SSH hoặc mật khẩu);
#  tag phải đã được đẩy lên GitHub (scripts/release.sh làm việc này).
#  update.sh trên VPS tự sao lưu DB, build khi bản cũ còn chạy, migrate, chuyển bản và TỰ QUAY LẠI nếu lỗi.
# =============================================================================
set -Eeuo pipefail

c_red=$'\e[31m'; c_grn=$'\e[32m'; c_ylw=$'\e[33m'; c_blu=$'\e[36m'; c_b=$'\e[1m'; c_0=$'\e[0m'
say()  { printf '%s\n' "$*"; }
ok()   { printf '%s✓%s %s\n' "$c_grn" "$c_0" "$*"; }
warn() { printf '%s!%s %s\n' "$c_ylw" "$c_0" "$*"; }
die()  { printf '%s✗ %s%s\n' "$c_red" "$*" "$c_0" >&2; exit 1; }
title(){ printf '\n%s%s== %s ==%s\n' "$c_b" "$c_blu" "$*" "$c_0"; }

HOST="${1:-${DEPLOY_HOST:-}}"
TAG="${2:-}"
DIR="${DEPLOY_DIR:-/opt/ai-cv}"
PORT="${DEPLOY_SSH_PORT:-22}"
URL="${DEPLOY_URL:-}"
REMOTE="${DEPLOY_REMOTE:-sharejob}"

# Kiểm tra mọi giá trị trước khi ghép vào lệnh chạy trên máy chủ (chặn chèn lệnh / tuỳ chọn ssh)
[[ -n "$HOST" ]] || die "Thiếu máy chủ. Dùng: bash deploy/remote-update.sh user@host [vX.Y.Z]"
[[ "$HOST" =~ ^[A-Za-z0-9_][A-Za-z0-9_.@:-]*$ ]] || die "Máy chủ không hợp lệ: $HOST"
[[ "$DIR" =~ ^/[A-Za-z0-9_./-]+$ && "$DIR" != *..* ]] || die "DEPLOY_DIR không hợp lệ: $DIR"
[[ "$PORT" =~ ^[0-9]{1,5}$ ]] || die "DEPLOY_SSH_PORT không hợp lệ: $PORT"
if [[ -n "$TAG" ]]; then
  [[ ${#TAG} -le 64 && "$TAG" =~ ^v?[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$ ]] || die "Tag không hợp lệ: chỉ nhận dạng v1.2.3 hoặc v1.2.3-rc.1"
fi
if [[ -n "$URL" ]]; then
  [[ "$URL" =~ ^https?://[A-Za-z0-9.:-]+/?$ ]] || die "DEPLOY_URL không hợp lệ (dạng https://ten-mien)"
fi
title "Cập nhật $HOST (${TAG:-bản mới nhất})"

# Tag phải đã có trên GitHub, nếu không update.sh trên VPS sẽ báo "không tìm thấy tag"
if [[ -n "$TAG" ]] && git rev-parse --git-dir >/dev/null 2>&1 && git remote get-url "$REMOTE" >/dev/null 2>&1; then
  if git ls-remote --exit-code --tags "$REMOTE" "refs/tags/$TAG" >/dev/null 2>&1; then
    ok "Tag $TAG đã có trên GitHub"
  else
    die "Tag $TAG chưa có trên GitHub ($REMOTE). Đẩy tag trước: git push $REMOTE $TAG (hoặc chạy scripts/release.sh)."
  fi
fi

# Root thì chạy thẳng, không phải root thì dùng sudo (hỏi mật khẩu được vì có ssh -t). Không có thư mục cài → thoát mã 3.
# TAG đã được kiểm tra ở trên (chỉ chữ, số, dấu chấm, gạch) nên ghép vào lệnh là an toàn.
REMOTE_CMD="cd '$DIR' || exit 3; if [ \"\$(id -u)\" -eq 0 ]; then bash deploy/update.sh ${TAG}; else sudo bash deploy/update.sh ${TAG}; fi"

command -v ssh >/dev/null || die "Máy bạn chưa có ssh (Windows: dùng Git Bash hoặc bật OpenSSH Client)."
say "Chạy trên VPS: deploy/update.sh ${TAG} (trong $DIR)"
say "Quá trình mất vài phút (build), web gián đoạn khoảng 10-30 giây lúc chuyển bản."
echo
set +e
ssh -t -p "$PORT" -o ServerAliveInterval=30 -o ServerAliveCountMax=20 -- "$HOST" "$REMOTE_CMD"
status=$?
set -e
echo
if [[ $status -ne 0 ]]; then
  case $status in
    255) die "Không SSH được vào $HOST (cổng $PORT). Kiểm tra IP, cổng, khoá SSH." ;;
    3)   die "Không thấy thư mục $DIR trên VPS. Chưa cài? Chạy deploy/install.sh trước (xem README, mục Triển khai lên VPS)." ;;
    2)   die "VPS đang chạy một lần cập nhật khác. Chờ xong rồi chạy lại." ;;
    *)   die "Cập nhật thất bại (mã $status). update.sh đã tự quay về bản cũ nếu lỗi sau khi build; xem log phía trên. Kiểm tra: ssh $HOST 'cd $DIR && docker compose ps'" ;;
  esac
fi
ok "update.sh báo thành công"

if [[ -n "$URL" ]]; then
  command -v curl >/dev/null || { warn "Không có curl - bỏ qua kiểm tra sức khoẻ."; exit 0; }
  say "Kiểm tra ${URL%/}/api/health ..."
  for i in 1 2 3 4 5 6; do
    if curl -fsS -m 10 -o /dev/null "${URL%/}/api/health"; then ok "Web phản hồi bình thường"; exit 0; fi
    sleep 5
  done
  die "Web chưa phản hồi ở ${URL%/}/api/health sau 30 giây. Xem: ssh $HOST 'cd $DIR && docker compose logs --tail=100 web'"
fi
ok "Xong. Đặt DEPLOY_URL=https://ten-mien để script tự kiểm tra web sau mỗi lần cập nhật."
