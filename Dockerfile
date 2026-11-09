# Ảnh dùng chung cho web và worker. Có sẵn Chromium để xuất PDF.
FROM mcr.microsoft.com/playwright:v1.63.0-noble AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH NEXT_TELEMETRY_DISABLED=1 TZ=Asia/Ho_Chi_Minh
RUN corepack enable && corepack prepare pnpm@10.28.0 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml ./
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile

FROM deps AS build
COPY . .
RUN pnpm prisma generate && pnpm next build

FROM base AS runner
# Phiên bản ghi vào ảnh (deploy/update.sh truyền vào): tag semver (rỗng nếu build từ nhánh), commit, thời điểm build
ARG GIT_SHA=unknown
ARG GIT_TAG=
ARG BUILD_TIME=unknown
ENV NODE_ENV=production GIT_SHA=$GIT_SHA GIT_TAG=$GIT_TAG BUILD_TIME=$BUILD_TIME
COPY --from=build /app ./
# Chromium của ảnh Playwright nằm trong /ms-playwright - src/server/cv/pdf.ts tự tìm
EXPOSE 3000
CMD ["pnpm", "start"]
