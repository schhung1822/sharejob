# Bộ cập nhật AI-CV: Docker CLI + compose + git + Node (máy chủ HTTP nội bộ không phụ thuộc thư viện).
FROM docker:27-cli
RUN apk add --no-cache bash git nodejs curl coreutils tzdata gzip
ENV TZ=Asia/Ho_Chi_Minh
COPY server.mjs /updater/server.mjs
EXPOSE 9000
# Ảnh docker:*-cli có docker-entrypoint.sh tự chèn "docker" trước tham số nếu đó là lệnh con của docker -
# "node" trùng lệnh "docker node" (Swarm) → container chạy `docker node ...`, in trợ giúp rồi thoát, khởi động lại mãi.
# Ghi đè ENTRYPOINT để chạy thẳng Node.js.
ENTRYPOINT ["node", "/updater/server.mjs"]
