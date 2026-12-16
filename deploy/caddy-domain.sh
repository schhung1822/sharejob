#!/usr/bin/env bash
# =============================================================================
#  Thêm domain của AI-CV vào Caddy chạy trong Docker của dự án khác (đang giữ cổng 80/443).
#  Không cần thao tác gì trên Cloudflare: chỉ cần bản ghi A của domain trỏ về VPS (DNS only),
#  Caddy tự xin chứng chỉ Let's Encrypt.
#
#  Chạy trên VPS:  sudo bash caddy-domain.sh            (đọc domain và tên Caddy từ /opt/ai-cv/.env)
#  Gỡ ra:          sudo bash caddy-domain.sh --remove
#  Biến tuỳ chọn:  APP_DIR (mặc định /opt/ai-cv), DOMAIN, CADDY_CONTAINER
#
#  Chỉ THÊM một khối có đánh dấu vào cuối Caddyfile (sao lưu trước), kiểm tra bằng `caddy validate`,
#  nạp lại không gián đoạn; lỗi ở bước nào thì trả Caddyfile về y nguyên.
#  Lưu ý: nếu dự án kia ghi đè Caddyfile khi cập nhật thì chạy lại script này.
# =============================================================================
set -Eeuo pipefail

c_red=$'\e[31m'; c_grn=$'\e[32m'; c_ylw=$'\e[33m'; c_b=$'\e[1m'; c_0=$'\e[0m'
say()  { printf '%s\n' "$*"; }
ok()   { printf '%s✓%s %s\n' "$c_grn" "$c_0" "$*"; }
warn() { printf '%s!%s %s\n' "$c_ylw" "$c_0" "$*"; }
die()  { printf '%s✗ %s%s\n' "$c_red" "$*" "$c_0" >&2; exit 1; }

REMOVE=0
case "${1:-}" in
  "") ;;
  --remove) REMOVE=1 ;;
  *) die "Tham số không hiểu: $1 (chỉ có --remove)" ;;
esac

[[ $EUID -eq 0 ]] || die "Chạy bằng quyền root: sudo bash $0"
APP_DIR="${APP_DIR:-/opt/ai-cv}"
[[ -f "$APP_DIR/.env" ]] || die "Không thấy $APP_DIR/.env - cài AI-CV trước."
env_get() { grep -E "^$1=" "$APP_DIR/.env" | tail -n1 | cut -d= -f2- || true; }

DOMAIN="${DOMAIN:-$(env_get DOMAIN)}"
[[ "$DOMAIN" =~ ^([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$ ]] || die "Domain không hợp lệ: '$DOMAIN'"

CTR="${CADDY_CONTAINER:-}"
if [[ -z "$CTR" ]]; then
  kind="$(env_get PROXY_KIND)"
  [[ "$kind" == docker:* ]] && CTR="${kind#docker:}"
fi
[[ -n "$CTR" ]] || CTR="$(docker ps --filter publish=443 --format '{{.Names}}' | sed -n '1p')"
[[ "$CTR" =~ ^[A-Za-z0-9][A-Za-z0-9_.-]*$ ]] || die "Không xác định được container Caddy đang giữ cổng 443."
image="$(docker inspect -f '{{.Config.Image}}' "$CTR" 2>/dev/null)" || die "Không thấy container $CTR."
[[ "$image" == *caddy* ]] || die "$CTR không phải Caddy (ảnh $image) - script này chỉ hỗ trợ Caddy."

# Caddyfile: đường dẫn trong container (theo --config) → đường dẫn trên máy chủ (theo mount)
cmd="$(docker inspect -f '{{join .Config.Cmd " "}}' "$CTR")"
CF_IN="$(sed -n 's/.*--config[ =]\([^ ]*\).*/\1/p' <<<"$cmd")"
CF_IN="${CF_IN:-/etc/caddy/Caddyfile}"
[[ "$CF_IN" != *.json ]] || die "$CTR dùng cấu hình JSON ($CF_IN) - không tự sửa được."
CF_HOST=""
while IFS='|' read -r dst src; do
  [[ -n "$dst" ]] || continue
  if [[ "$CF_IN" == "$dst" ]]; then CF_HOST="$src"; break; fi
  if [[ "$CF_IN" == "$dst"/* ]]; then CF_HOST="$src${CF_IN#"$dst"}"; fi
done <<<"$(docker inspect -f '{{range .Mounts}}{{.Destination}}|{{.Source}}{{println}}{{end}}' "$CTR")"
[[ -n "$CF_HOST" && -f "$CF_HOST" ]] || die "Không tìm thấy Caddyfile của $CTR trên máy chủ (trong container: $CF_IN)."

validate() { docker exec "$CTR" caddy validate --config "$CF_IN" --adapter caddyfile >"$WORK/validate.log" 2>&1; }
reload() { docker exec "$CTR" caddy reload --config "$CF_IN" --adapter caddyfile >"$WORK/reload.log" 2>&1; }

WORK="$(mktemp -d)"
BAK=""
CHANGED=0
# Thoát giữa chừng (lỗi, Ctrl+C) khi đã sửa mà chưa xong → trả Caddyfile về như cũ
cleanup() {
  if (( CHANGED )); then
    cat "$BAK" > "$CF_HOST"
    reload || true
    warn "Đã trả Caddyfile của $CTR về y nguyên (bản sao: $BAK)."
  fi
  rm -rf "$WORK"
}
trap cleanup EXIT

say "Domain: ${c_b}$DOMAIN${c_0} · Caddy: ${c_b}$CTR${c_0} ($image) · Caddyfile: $CF_HOST"
validate || { cat "$WORK/validate.log"; die "Caddyfile hiện tại của $CTR đã không qua kiểm tra - không sửa gì."; }

BEGIN="# >>> ai-cv $DOMAIN (thêm bởi deploy/caddy-domain.sh)"
END="# <<< ai-cv $DOMAIN"
# Bản không có khối AI-CV cũ (chạy lại không bị trùng), bỏ luôn các dòng trống ở cuối
awk -v b="# >>> ai-cv $DOMAIN " -v e="$END" '
  index($0, b) == 1 { skip = 1 }
  !skip { if ($0 == "") blank++; else { while (blank > 0) { print ""; blank-- }; print } }
  $0 == e { skip = 0 }' "$CF_HOST" > "$WORK/Caddyfile"

if (( ! REMOVE )); then
  if grep -vE '^[[:space:]]*#' "$WORK/Caddyfile" | grep -qE "(^|[[:space:],/])${DOMAIN//./\\.}([[:space:],:{]|\$)"; then
    die "Caddyfile đã có cấu hình khác cho $DOMAIN (không do script này thêm) - không sửa gì. Xem: $CF_HOST"
  fi
  # Caddy phải gọi được web AI-CV qua mạng Docker chung trước khi trỏ domain vào
  reach() { docker exec "$CTR" wget -q -T 8 -O - http://ai-cv-web:3000/api/health >/dev/null 2>&1; }
  if ! reach; then
    say "Caddy chưa gọi được web AI-CV - nối lại web vào mạng của proxy..."
    # Không giới hạn ở "web": container chuyển tiếp ai-cv-link (nối vào mạng của proxy) cũng cần chạy
    (cd "$APP_DIR" && docker compose up -d) >/dev/null 2>&1 || true
    for _ in 1 2 3 4 5 6 7 8 9 10; do reach && break; sleep 3; done
    reach || die "$CTR không gọi được http://ai-cv-web:3000. Chưa sửa gì. Xem: cd $APP_DIR && docker compose ps"
  fi
  ok "$CTR gọi được web AI-CV"
  cat >> "$WORK/Caddyfile" <<EOF

$BEGIN
$DOMAIN {
	encode zstd gzip
	reverse_proxy ai-cv-web:3000 {
		# Ghi đè để không ai giả được địa chỉ IP (app tin header này khi TRUST_CF_HEADERS=true)
		header_up CF-Connecting-IP {remote_host}
	}
}
$END
EOF
elif ! grep -qF "# >>> ai-cv $DOMAIN " "$CF_HOST"; then
  ok "Caddyfile không có khối AI-CV cho $DOMAIN - không có gì để gỡ."
  exit 0
fi

mkdir -p "$APP_DIR/backups"
BAK="$APP_DIR/backups/caddy-$CTR-$(date +%Y%m%d-%H%M%S).bak"
cp "$CF_HOST" "$BAK"
CHANGED=1
# Ghi đè nội dung (không thay file) - Caddyfile mount dạng một file thì container mới thấy thay đổi
cat "$WORK/Caddyfile" > "$CF_HOST"

if (( ! REMOVE )) && ! docker exec "$CTR" grep -qF "$BEGIN" "$CF_IN"; then
  die "$CTR không thấy thay đổi (Caddyfile bị thay file sau khi container khởi động). Chạy: docker restart $CTR (dự án đó gián đoạn vài giây) rồi chạy lại script."
fi
validate || { cat "$WORK/validate.log"; die "Cấu hình mới không qua kiểm tra."; }
reload || { cat "$WORK/reload.log"; die "Không nạp lại được Caddy."; }
CHANGED=0
ok "Đã nạp cấu hình mới (bản sao lưu: $BAK)"

if (( REMOVE )); then ok "Đã gỡ $DOMAIN khỏi $CTR."; exit 0; fi

say "Đang chờ Caddy xin chứng chỉ SSL (tối đa khoảng 2 phút)..."
for _ in $(seq 1 24); do
  if curl -fsS -m 5 --resolve "$DOMAIN:443:127.0.0.1" "https://$DOMAIN/api/health" 2>/dev/null | grep -q '"ok"'; then
    ok "${c_b}https://$DOMAIN${c_0} đã vào AI-CV."
    say "Giữ bản ghi DNS ở chế độ DNS only (đám mây xám)."
    exit 0
  fi
  sleep 5
done
warn "Đã thêm cấu hình nhưng chưa có chứng chỉ. Nhật ký Caddy về $DOMAIN:"
docker logs --since 5m "$CTR" 2>&1 | grep -F "$DOMAIN" | tail -n 8 || true
die "Kiểm tra bản ghi A của $DOMAIN trỏ về VPS (đám mây xám) và cổng 80/443 mở, rồi chạy lại script."
