# Bộ cập nhật AI-CV: Docker CLI + compose + git + Node (máy chủ HTTP nội bộ không phụ thuộc thư viện).
FROM docker:27-cli
RUN apk add --no-cache bash git nodejs curl coreutils tzdata gzip
ENV TZ=Asia/Ho_Chi_Minh
COPY server.mjs /updater/server.mjs
EXPOSE 9000
CMD ["node", "/updater/server.mjs"]
