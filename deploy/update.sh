#!/usr/bin/env bash
# Cập nhật AI-CV theo git tag (semver, VD v1.4.0).
# - Chạy từ Admin › Cập nhật hệ thống (qua container updater, tag truyền bằng biến môi trường UPDATE_REF),
#   hoặc tay:  sudo bash deploy/update.sh            -> tag semver mới nhất (bỏ qua pre-release);
#                                                       repo chưa có tag nào thì lấy đầu nhánh GITHUB_BRANCH
#              sudo bash deploy/update.sh v1.2.3     -> đúng tag v1.2.3 (cũ hơn = quay lại bản cũ)
# - Đọc GITHUB_USERNAME / GITHUB_TOKEN / GITHUB_REPO / GITHUB_BRANCH trong .env
# - Thứ tự an toàn: sao lưu DB → build (bản cũ vẫn chạy) → migrate → chuyển bản → kiểm tra sức khoẻ → lỗi thì quay lại
# - Quay về tag cũ hơn KHÔNG hoàn tác thay đổi cấu trúc DB (migration). Cần thì khôi phục từ bản sao lưu ở bước 2.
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

# Tag hợp lệ - giống TAG_RE trong src/server/system/semver.ts và deploy/updater/ref.mjs
TAG_RE='^v?[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$'
STABLE_TAG_RE='^v?[0-9]+\.[0-9]+\.[0-9]+$'
REQUESTED_REF="${UPDATE_REF:-${1:-}}"
if [[ -n "$REQUESTED_REF" ]] && { [[ ${#REQUESTED_REF} -gt 64 ]] || ! [[ "$REQUESTED_REF" =~ $TAG_RE ]]; }; then
  echo "Tag không hợp lệ: chỉ nhận dạng v1.2.3 hoặc v1.2.3-rc.1" >&2
  exit 1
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

# Tag semver ổn định mới nhất trong repo cục bộ (bỏ pre-release), rỗng nếu chưa có tag nào
latest_stable_tag() {
  git tag -l | grep -E "$STABLE_TAG_RE" \
    | sed -E 's/^(v?)([0-9]+)\.([0-9]+)\.([0-9]+)$/\2 \3 \4 &/' \
    | sort -k1,1n -k2,2n -k3,3n | tail -n1 | awk '{print $4}' || true
}
# Tag semver gắn đúng vào commit $1 (ưu tiên bản ổn định), rỗng nếu không có
tag_at() {
  local tags
  tags="$(git tag --points-at "$1" 2>/dev/null | grep -E "$TAG_RE" || true)"
  { grep -E "$STABLE_TAG_RE" <<<"$tags" || true; printf '%s\n' "$tags"; } | grep -v '^$' | head -n1 || true
}
label() { # "v1.4.0 (abc1234)" hoặc "abc1234"
  local t
  t="$(tag_at "$1")"
  if [[ -n "$t" ]]; then printf '%s (%s)' "$t" "${1:0:7}"; else printf '%s' "${1:0:7}"; fi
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

if [[ -n "$REQUESTED_REF" ]]; then
  step 1 "Lấy phiên bản $REQUESTED_REF từ GitHub ($GH_REPO)"
else
  step 1 "Lấy phiên bản mới nhất từ GitHub ($GH_REPO)"
fi
# UPDATE_REMOTE_URL: chỉ dùng khi kiểm thử hoặc dùng mirror; mặc định là GitHub
git remote set-url origin "${UPDATE_REMOTE_URL:-https://github.com/$GH_REPO.git}"
# Refspec tag tường minh + --prune: tag đã xoá trên GitHub cũng bị xoá ở đây (--tags không prune tag);
# "+" / --force: tag bị gắn lại trên GitHub được cập nhật theo
git_auth fetch --prune --force origin \
  "+refs/heads/$GH_BRANCH:refs/remotes/origin/$GH_BRANCH" "+refs/tags/*:refs/tags/*"
PREV="$(git rev-parse HEAD)"
if [[ -n "$REQUESTED_REF" ]]; then
  if ! TARGET="$(git rev-parse --verify --quiet "refs/tags/$REQUESTED_REF^{commit}")"; then
    echo "Không tìm thấy tag $REQUESTED_REF trên GitHub." >&2
    exit 1
  fi
  TARGET_TAG="$REQUESTED_REF"
else
  TARGET_TAG="$(latest_stable_tag)"
  if [[ -n "$TARGET_TAG" ]]; then
    TARGET="$(git rev-parse --verify "refs/tags/$TARGET_TAG^{commit}")"
  else
    info "Repo chưa có tag phiên bản nào - dùng đầu nhánh $GH_BRANCH"
    TARGET="$(git rev-parse "origin/$GH_BRANCH")"
    TARGET_TAG="$(tag_at "$TARGET")"
  fi
fi
PREV_LABEL="$(label "$PREV")"
TARGET_LABEL="$(label "$TARGET")"
[[ -n "$TARGET_TAG" ]] && TARGET_LABEL="$TARGET_TAG (${TARGET:0:7})"
info "Hiện tại: $PREV_LABEL · Đích: $TARGET_LABEL"
if [[ "$PREV" == "$TARGET" && "${FORCE_REBUILD:-}" != "1" ]]; then
  info "Hệ thống đã ở phiên bản này."
  echo "CAP_NHAT_THANH_CONG"
  exit 0
fi
# Không tự hạ phiên bản: chỉ quay lại bản cũ khi tag được chỉ định rõ (từ web hoặc tham số dòng lệnh)
if [[ -z "$REQUESTED_REF" && "$PREV" != "$TARGET" ]] && git merge-base --is-ancestor "$TARGET" "$PREV" 2>/dev/null; then
  if [[ -n "$TARGET_TAG" ]]; then
    info "Đang chạy bản mới hơn $TARGET_TAG - không cần cập nhật (muốn quay lại: sudo bash deploy/update.sh $TARGET_TAG)"
  else
    info "Đang chạy bản mới hơn đầu nhánh $GH_BRANCH - không cần cập nhật."
  fi
  echo "CAP_NHAT_THANH_CONG"
  exit 0
fi
DOWNGRADE=""
if [[ "$PREV" != "$TARGET" ]] && git merge-base --is-ancestor "$TARGET" "$PREV" 2>/dev/null; then
  DOWNGRADE=1
  info "Đây là QUAY LẠI phiên bản cũ hơn. Các thay đổi sẽ bị gỡ:"
  git log --oneline "$TARGET..$PREV" | head -n 30 | sed 's/^/    - /' || true
  info "Lưu ý: cấu trúc cơ sở dữ liệu (migration) KHÔNG được hoàn tác tự động."
else
  git log --oneline "$PREV..$TARGET" | head -n 30 | sed 's/^/    · /' || true
fi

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
info "Mã nguồn: $TARGET_LABEL"

rollback() {
  echo
  echo "!! $1 - đang quay lại phiên bản $PREV_LABEL"
  git reset --hard "$PREV" || true
  if docker image inspect ai-cv-app:rollback >/dev/null 2>&1; then
    docker tag ai-cv-app:rollback ai-cv-app:latest
    compose up -d --no-deps web worker || true
  fi
  echo "!! Đã quay lại bản cũ. Bản sao lưu DB: ${BACKUP#"$APP_DIR"/}"
  exit 1
}

step 4 "Build phiên bản mới (bản đang chạy không bị gián đoạn)"
# GIT_TAG/GIT_SHA/BUILD_TIME được ghi vào ảnh (Dockerfile) - Admin hiển thị phiên bản đang chạy
export GIT_SHA="$TARGET" GIT_TAG="$TARGET_TAG" BUILD_TIME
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
info "Web đã chạy bản $TARGET_LABEL"

step 7 "Hoàn tất"
docker image rm ai-cv-app:rollback >/dev/null 2>&1 || true
docker image prune -f >/dev/null 2>&1 || true
CHANGED_UPDATER="$(git diff --name-only "$PREV" "$TARGET" -- deploy/updater | head -n1 || true)"
CHANGED_COMPOSE="$(git diff --name-only "$PREV" "$TARGET" -- docker-compose.yml deploy/generated | head -n1 || true)"
echo "CAP_NHAT_THANH_CONG"
info "Đã cập nhật $PREV_LABEL → $TARGET_LABEL"
if [[ -n "$DOWNGRADE" ]]; then
  info "Đã quay về bản cũ hơn. Nếu web báo lỗi dữ liệu, khôi phục DB từ ${BACKUP#"$APP_DIR"/} (xem README › Vận hành)."
fi
if [[ -n "$CHANGED_COMPOSE" ]]; then
  info "docker-compose.yml thay đổi - áp dụng cho các dịch vụ còn lại"
  compose up -d --remove-orphans postgres redis >/dev/null 2>&1 || true
fi
if [[ -n "$CHANGED_UPDATER" ]]; then
  info "Bộ cập nhật có phiên bản mới - khởi động lại chính nó (bước cuối)"
  compose up -d --no-deps --build updater >/dev/null 2>&1 &
fi
exit 0
