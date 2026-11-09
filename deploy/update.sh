#!/usr/bin/env bash
# Cập nhật AI-CV lên bản mới nhất của nhánh GitHub đã cấu hình.
# - Chạy từ Admin › Cập nhật hệ thống (qua container updater), hoặc tay: sudo bash deploy/update.sh
# - Đọc GITHUB_USERNAME / GITHUB_TOKEN / GITHUB_REPO / GITHUB_BRANCH trong .env
# - Thứ tự an toàn: sao lưu DB → build (bản cũ vẫn chạy) → migrate → chuyển bản → kiểm tra sức khoẻ → lỗi thì quay lại
set -Eeuo pipefail

APP_DIR="${APP_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
STATE_DIR="$APP_DIR/deploy/state"
mkdir -p "$STATE_DIR" "$APP_DIR/backups"

# Chạy tay: chạy từ bản sao để git reset không thay file đang chạy
if [[ -z "${RUN_FROM_UPDATER:-}" && -z "${UPDATE_SELF_COPY:-}" ]]; then
  tmp="$(mktemp /tmp/ai-cv-update.XXXXXX.sh)"
  cp "$0" "$tmp"
  UPDATE_SELF_COPY=1 APP_DIR="$APP_DIR" exec bash "$tmp" "$@"
fi

cd "$APP_DIR"
LOCK="$STATE_DIR/update.lock"
if ! mkdir "$LOCK" 2>/dev/null; then
  if [[ -n "$(find "$LOCK" -maxdepth 0 -mmin +60 2>/dev/null)" ]]; then rm -rf "$LOCK" && mkdir "$LOCK"; else
    echo "Đang có một lần cập nhật khác chạy. Bạn thử lại sau." >&2
    exit 2
  fi
fi
trap 'rm -rf "$LOCK"' EXIT

step() { echo; echo "==> [$1/7] $2"; }
info() { echo "    $*"; }

env_get() { # đọc KEY từ .env mà không source (an toàn với ký tự đặc biệt)
  local line
  line="$(grep -E "^$1=" .env 2>/dev/null | tail -n1 || true)"
  line="${line#*=}"
  line="${line%\"}"; line="${line#\"}"
  printf '%s' "$line"
}

GH_USER="$(env_get GITHUB_USERNAME)"
GH_TOKEN="$(env_get GITHUB_TOKEN)"
GH_REPO="$(env_get GITHUB_REPO)"
GH_BRANCH="$(env_get GITHUB_BRANCH)"
GH_BRANCH="${GH_BRANCH:-main}"
if [[ -z "$GH_USER" || -z "$GH_TOKEN" || -z "$GH_REPO" ]]; then
  echo "Thiếu GITHUB_USERNAME / GITHUB_TOKEN / GITHUB_REPO trong .env" >&2
  exit 1
fi
# Chặn giá trị lạ trong .env bị hiểu thành tuỳ chọn của git (VD nhánh bắt đầu bằng "-")
[[ "$GH_REPO" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]] || { echo "GITHUB_REPO không hợp lệ (dạng owner/ten-repo)" >&2; exit 1; }
[[ "$GH_BRANCH" =~ ^[A-Za-z0-9_][A-Za-z0-9_./-]*$ && "$GH_BRANCH" != *..* ]] || { echo "GITHUB_BRANCH không hợp lệ" >&2; exit 1; }
AUTH_HEADER="Authorization: Basic $(printf '%s:%s' "$GH_USER" "$GH_TOKEN" | base64 | tr -d '\n')"
# Token truyền qua biến môi trường của riêng lệnh git (không nằm trong dòng lệnh - `ps` không thấy, không ghi vào .git/config)
git_auth() { GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=http.extraHeader GIT_CONFIG_VALUE_0="$AUTH_HEADER" git "$@"; }
compose() { docker compose --project-directory "$APP_DIR" "$@"; }

git config --global --add safe.directory "$APP_DIR" >/dev/null 2>&1 || true

step 1 "Lấy phiên bản mới từ GitHub ($GH_REPO, nhánh $GH_BRANCH)"
# UPDATE_REMOTE_URL: chỉ dùng khi kiểm thử hoặc dùng mirror; mặc định là GitHub
git remote set-url origin "${UPDATE_REMOTE_URL:-https://github.com/$GH_REPO.git}"
git_auth fetch --prune origin "$GH_BRANCH"
PREV="$(git rev-parse HEAD)"
TARGET="$(git rev-parse "origin/$GH_BRANCH")"
info "Hiện tại: ${PREV:0:7} · Mới nhất: ${TARGET:0:7}"
if [[ "$PREV" == "$TARGET" && "${FORCE_REBUILD:-}" != "1" ]]; then
  info "Hệ thống đã ở phiên bản mới nhất."
  echo "CAP_NHAT_THANH_CONG"
  exit 0
fi
git log --oneline "$PREV..$TARGET" | head -n 30 | sed 's/^/    · /' || true

step 2 "Sao lưu cơ sở dữ liệu"
BACKUP="$APP_DIR/backups/db-$(date +%Y%m%d-%H%M%S)-${PREV:0:7}.sql.gz"
# Bản sao lưu chứa toàn bộ DB (dữ liệu đã mã hoá, hash, cấu hình): chỉ root đọc được
chmod 700 "$APP_DIR/backups"
if (umask 077 && compose exec -T postgres pg_dump -U postgres -d ai_cv | gzip > "$BACKUP"); then
  info "Đã lưu $(du -h "$BACKUP" | cut -f1) vào ${BACKUP#"$APP_DIR"/}"
else
  echo "Không sao lưu được cơ sở dữ liệu - dừng cập nhật." >&2
  rm -f "$BACKUP"
  exit 1
fi
ls -1t "$APP_DIR"/backups/db-*.sql.gz 2>/dev/null | tail -n +11 | xargs -r rm -f

step 3 "Chuẩn bị mã nguồn và giữ bản dự phòng"
docker image inspect ai-cv-app:latest >/dev/null 2>&1 && docker tag ai-cv-app:latest ai-cv-app:rollback
git reset --hard "$TARGET"
info "Mã nguồn: ${TARGET:0:7}"

rollback() {
  echo
  echo "!! $1 - đang quay lại phiên bản ${PREV:0:7}"
  git reset --hard "$PREV" || true
  if docker image inspect ai-cv-app:rollback >/dev/null 2>&1; then
    docker tag ai-cv-app:rollback ai-cv-app:latest
    compose up -d --no-deps web worker || true
  fi
  echo "!! Đã quay lại bản cũ. Bản sao lưu DB: ${BACKUP#"$APP_DIR"/}"
  exit 1
}

step 4 "Build phiên bản mới (bản đang chạy không bị gián đoạn)"
export GIT_SHA="$TARGET" BUILD_TIME
BUILD_TIME="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
compose build web || rollback "Build lỗi"

step 5 "Cập nhật cấu trúc cơ sở dữ liệu"
compose run --rm --no-deps -T web pnpm db:migrate || rollback "Migrate lỗi (DB chưa đổi nếu lỗi ngay từ đầu; nếu không, khôi phục từ bản sao lưu)"
compose run --rm --no-deps -T web pnpm db:seed || info "Seed có cảnh báo - bỏ qua"

step 6 "Chuyển sang phiên bản mới"
compose up -d --no-deps web worker
ok=""
for _ in $(seq 1 "${HEALTH_TRIES:-40}"); do
  sleep 3
  if compose exec -T web node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >/dev/null 2>&1; then
    ok=1
    break
  fi
done
[[ -n "$ok" ]] || rollback "Bản mới không khởi động được trong 2 phút"
info "Web đã chạy bản ${TARGET:0:7}"

step 7 "Hoàn tất"
docker image rm ai-cv-app:rollback >/dev/null 2>&1 || true
docker image prune -f >/dev/null 2>&1 || true
CHANGED_UPDATER="$(git diff --name-only "$PREV" "$TARGET" -- deploy/updater | head -n1 || true)"
CHANGED_COMPOSE="$(git diff --name-only "$PREV" "$TARGET" -- docker-compose.yml deploy/generated | head -n1 || true)"
echo "CAP_NHAT_THANH_CONG"
info "Đã cập nhật ${PREV:0:7} → ${TARGET:0:7}"
if [[ -n "$CHANGED_COMPOSE" ]]; then
  info "docker-compose.yml thay đổi - áp dụng cho các dịch vụ còn lại"
  compose up -d --remove-orphans postgres redis >/dev/null 2>&1 || true
fi
if [[ -n "$CHANGED_UPDATER" ]]; then
  info "Bộ cập nhật có phiên bản mới - khởi động lại chính nó (bước cuối)"
  compose up -d --no-deps --build updater >/dev/null 2>&1 &
fi
exit 0
