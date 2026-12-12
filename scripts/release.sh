#!/usr/bin/env bash
# =============================================================================
#  Phát hành bản mới lên GitHub và (tuỳ chọn) cập nhật VPS - một lệnh.
#
#    bash scripts/release.sh                        # tự tăng PATCH của tag mới nhất (v1.1.0 -> v1.1.1)
#    bash scripts/release.sh --minor                # v1.1.0 -> v1.2.0   (--major: v1.1.0 -> v2.0.0)
#    bash scripts/release.sh v1.2.0                 # đúng phiên bản này
#    bash scripts/release.sh --minor --deploy root@1.2.3.4
#    bash scripts/release.sh --dry-run              # chỉ in việc sẽ làm, không đẩy gì
#
#  Tuỳ chọn:  --deploy user@host   sau khi gắn tag, SSH vào VPS chạy deploy/update.sh (deploy/remote-update.sh)
#             --skip-checks        bỏ typecheck / lint / test (chỉ dùng khi đã chạy xanh ngay trước đó)
#             --yes                không hỏi xác nhận
#             --dry-run            không đẩy, không gắn tag, không deploy
#  Biến môi trường: RELEASE_REMOTE (mặc định sharejob), RELEASE_MAIN (mặc định main), DEPLOY_HOST, DEPLOY_URL, DEPLOY_DIR...
#
#  Các bước: kiểm tra cây làm việc sạch → typecheck + lint + test → đẩy nhánh hiện tại → đưa vào nhánh chính
#  (CHỈ fast-forward, không ghi đè, không --force) → gắn tag có chú thích → đẩy tag → (--deploy) cập nhật VPS.
#  Máy chủ production cập nhật theo TAG (xem README, mục "Phát hành phiên bản"): tag mới là thứ làm bản mới có hiệu lực.
#  Không bao giờ đẩy lên remote nào khác ngoài RELEASE_REMOTE (mặc định remote "sharejob" = repo mà VPS cài và cập nhật từ đó).
# =============================================================================
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

c_red=$'\e[31m'; c_grn=$'\e[32m'; c_ylw=$'\e[33m'; c_blu=$'\e[36m'; c_b=$'\e[1m'; c_0=$'\e[0m'
say()  { printf '%s\n' "$*"; }
ok()   { printf '%s✓%s %s\n' "$c_grn" "$c_0" "$*"; }
warn() { printf '%s!%s %s\n' "$c_ylw" "$c_0" "$*"; }
die()  { printf '%s✗ %s%s\n' "$c_red" "$*" "$c_0" >&2; exit 1; }
title(){ printf '\n%s%s== %s ==%s\n' "$c_b" "$c_blu" "$*" "$c_0"; }

REMOTE="${RELEASE_REMOTE:-sharejob}"
MAIN="${RELEASE_MAIN:-main}"
VERSION=""
BUMP="patch"
DEPLOY_TO="${DEPLOY_HOST:-}"
SKIP_CHECKS=0
ASSUME_YES=0
DRY=0

usage() { sed -n '2,22p' "$0" | sed 's/^# \{0,1\}//'; }

while [[ $# -gt 0 ]]; do
  case "$1" in
    -h|--help) usage; exit 0 ;;
    --patch) BUMP=patch ;;
    --minor) BUMP=minor ;;
    --major) BUMP=major ;;
    --deploy) [[ $# -ge 2 ]] || die "--deploy cần user@host"; DEPLOY_TO="$2"; shift ;;
    --skip-checks) SKIP_CHECKS=1 ;;
    --yes|-y) ASSUME_YES=1 ;;
    --dry-run) DRY=1 ;;
    v[0-9]*) VERSION="$1" ;;
    *) die "Tham số không hiểu: $1 (xem: bash scripts/release.sh --help)" ;;
  esac
  shift
done

run() { if (( DRY )); then say "  [dry-run] $*"; else "$@"; fi; }
confirm() {
  (( ASSUME_YES )) && return 0
  [[ -t 0 ]] || die "Không có bàn phím để hỏi xác nhận. Thêm --yes nếu bạn chắc chắn."
  local a; read -r -p "$1 [y/N]: " a; [[ "$a" =~ ^[YyCc] ]]
}

# ------------------------------------------------------------------ 1. Kiểm tra trước
title "1. Kiểm tra trước khi phát hành"
git rev-parse --git-dir >/dev/null 2>&1 || die "Không phải thư mục git."
git remote get-url "$REMOTE" >/dev/null 2>&1 || die "Không có remote '$REMOTE'. Đặt RELEASE_REMOTE hoặc: git remote add $REMOTE <url>"
BRANCH="$(git rev-parse --abbrev-ref HEAD)"
[[ "$BRANCH" != "HEAD" ]] || die "Đang ở trạng thái detached HEAD. Chuyển sang một nhánh trước."
ok "Remote: $REMOTE ($(git remote get-url "$REMOTE"))"
ok "Nhánh hiện tại: $BRANCH ($(git rev-parse --short HEAD))"

if ! git diff --quiet 2>/dev/null || ! git diff --cached --quiet 2>/dev/null; then
  git status --short 2>/dev/null | sed -n '1,20p'
  die "Còn thay đổi chưa commit ở trên. Commit (hoặc stash) hết rồi chạy lại - tag chỉ gắn lên commit."
fi
ok "Cây làm việc sạch"

# Tài liệu kinh doanh nội bộ không được đẩy lên GitHub (CLAUDE.md, mục 12)
if [[ -n "$(git ls-files docs/share-jobs-doc)" && "${ALLOW_SHARE_DOCS:-}" != "1" ]]; then
  die "docs/share-jobs-doc đang được git theo dõi - đây là tài liệu nội bộ, không đẩy lên GitHub. Gỡ bằng: git rm -r --cached docs/share-jobs-doc"
fi
UNTRACKED="$(git ls-files --others --exclude-standard | grep -v '^docs/share-jobs-doc/' || true)"
if [[ -n "$UNTRACKED" ]]; then
  warn "File chưa được git theo dõi (SẼ KHÔNG có trong bản phát hành):"
  printf '%s\n' "$UNTRACKED" | sed -n '1,10p' | sed 's/^/    /'
fi

# ------------------------------------------------------------------ 2. Chọn phiên bản
title "2. Phiên bản"
TAGS_RAW="$(git ls-remote --tags --refs "$REMOTE" 2>/dev/null)" || die "Không đọc được tag trên $REMOTE (mạng hoặc quyền truy cập GitHub?)."
REMOTE_TAGS="$(printf '%s\n' "$TAGS_RAW" | awk '{print $2}' | sed 's#^refs/tags/##')"
LATEST="$(printf '%s\n' "$REMOTE_TAGS" | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' | sed 's/^v//' | sort -t. -k1,1n -k2,2n -k3,3n | tail -n1 || true)"

if [[ -z "$VERSION" ]]; then
  if [[ -z "$LATEST" ]]; then VERSION="v1.0.0"; else
    IFS=. read -r MA MI PA <<<"$LATEST"
    case "$BUMP" in
      major) VERSION="v$((MA + 1)).0.0" ;;
      minor) VERSION="v${MA}.$((MI + 1)).0" ;;
      *)     VERSION="v${MA}.${MI}.$((PA + 1))" ;;
    esac
  fi
fi
[[ ${#VERSION} -le 64 && "$VERSION" =~ ^v[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$ ]] \
  || die "Phiên bản '$VERSION' không hợp lệ: dạng v1.2.3 (hoặc v1.2.3-rc.1)."
if git rev-parse -q --verify "refs/tags/$VERSION" >/dev/null || printf '%s\n' "$REMOTE_TAGS" | grep -qx "$VERSION"; then
  die "Tag $VERSION đã tồn tại. Không gắn lại tag đã đẩy - phát hành số mới (README, mục Phát hành phiên bản)."
fi
if [[ -n "$LATEST" && "$VERSION" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  HIGHEST="$(printf '%s\n%s\n' "$LATEST" "${VERSION#v}" | sort -t. -k1,1n -k2,2n -k3,3n | tail -n1)"
  [[ "$HIGHEST" == "${VERSION#v}" ]] || die "$VERSION không lớn hơn bản mới nhất (v$LATEST). Máy chủ không tự hạ phiên bản."
fi
if [[ -n "$LATEST" ]]; then LATEST_LABEL="v$LATEST"; else LATEST_LABEL="chưa có tag"; fi
ok "Bản mới nhất trên $REMOTE: $LATEST_LABEL  →  sẽ phát hành $VERSION"

# ------------------------------------------------------------------ 3. Kiểm thử
title "3. Typecheck · lint · test"
if (( SKIP_CHECKS )); then
  warn "Bỏ qua kiểm thử (--skip-checks)."
elif (( DRY )); then
  say "  [dry-run] pnpm typecheck && pnpm lint && pnpm test"
else
  command -v pnpm >/dev/null || die "Chưa có pnpm. Cài: corepack enable"
  pnpm typecheck
  pnpm lint
  pnpm test
  ok "Xanh hết"
fi

# ------------------------------------------------------------------ 4. Đưa lên GitHub
title "4. Đẩy lên GitHub"
git fetch --quiet "$REMOTE" "$MAIN" || die "Không lấy được nhánh $MAIN từ $REMOTE."
if [[ "$BRANCH" != "$MAIN" ]] && ! git merge-base --is-ancestor "$REMOTE/$MAIN" HEAD; then
  die "$REMOTE/$MAIN có commit mà nhánh $BRANCH chưa có - không thể fast-forward. Chạy: git merge $REMOTE/$MAIN (hoặc rebase), kiểm thử lại rồi chạy script lần nữa."
fi
if [[ "$BRANCH" == "$MAIN" ]] && ! git merge-base --is-ancestor "$REMOTE/$MAIN" HEAD; then
  die "$MAIN cục bộ tụt hoặc lệch so với $REMOTE/$MAIN. Chạy: git pull --ff-only"
fi
AHEAD="$(git rev-list --count "$REMOTE/$MAIN..HEAD")"
say "Sẽ đưa $AHEAD commit vào $REMOTE/$MAIN:"
git log --oneline -n 15 "$REMOTE/$MAIN..HEAD" | sed 's/^/    /'
(( AHEAD > 15 )) && say "    ... và $((AHEAD - 15)) commit nữa"
say "Tag: $VERSION · $( [[ -n "$DEPLOY_TO" ]] && echo "sau đó cập nhật VPS $DEPLOY_TO" || echo "chưa deploy (thêm --deploy user@host để cập nhật VPS luôn)")"
if (( DRY )); then
  say "  (--dry-run: các lệnh dưới đây chỉ được in ra, không chạy)"
else
  confirm "Đẩy $BRANCH lên $REMOTE/$MAIN, gắn tag $VERSION và đẩy tag?" || die "Đã huỷ, chưa đẩy gì."
fi

if [[ "$BRANCH" != "$MAIN" ]]; then run git push -u "$REMOTE" "$BRANCH"; fi
# Không có --force: nếu main đã đổi trong lúc này thì git từ chối, không ghi đè công việc của người khác
run git push "$REMOTE" "HEAD:refs/heads/$MAIN"
run git tag -a "$VERSION" -m "$VERSION - $(git log -1 --format=%s)"
if ! run git push "$REMOTE" "$VERSION"; then
  warn "Đẩy tag thất bại. Tag mới chỉ nằm trên máy bạn: thử lại 'git push $REMOTE $VERSION', hoặc xoá bằng 'git tag -d $VERSION'."
  exit 1
fi
(( DRY )) || ok "Đã phát hành $VERSION lên $REMOTE"

# ------------------------------------------------------------------ 5. Deploy
if [[ -n "$DEPLOY_TO" ]]; then
  title "5. Cập nhật VPS"
  if (( DRY )); then say "  [dry-run] bash deploy/remote-update.sh $DEPLOY_TO $VERSION"; else
    # Kiểm tra tag trên đúng remote vừa đẩy (nếu đã đổi RELEASE_REMOTE)
    DEPLOY_REMOTE="${DEPLOY_REMOTE:-$REMOTE}" bash deploy/remote-update.sh "$DEPLOY_TO" "$VERSION"
  fi
else
  title "Bước tiếp theo - cập nhật VPS"
  say "  Từ máy này:   bash deploy/remote-update.sh root@IP_VPS $VERSION"
  say "  Trên VPS:     sudo bash /opt/ai-cv/deploy/update.sh $VERSION"
  say "  Hoặc từ web:  Admin › Cập nhật hệ thống › Cập nhật lên $VERSION"
fi
