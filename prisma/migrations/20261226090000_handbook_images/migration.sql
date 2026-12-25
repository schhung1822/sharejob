-- Ảnh quản trị viên tải lên cho cẩm nang (ảnh bìa và ảnh trong bài)
CREATE TABLE "HandbookImage" (
    "id" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "thumb" BYTEA NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HandbookImage_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "HandbookImage_createdAt_idx" ON "HandbookImage"("createdAt");
