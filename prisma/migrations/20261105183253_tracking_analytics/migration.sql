-- CreateTable
CREATE TABLE "Acquisition" (
    "userId" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "utmSource" TEXT,
    "utmMedium" TEXT,
    "utmCampaign" TEXT,
    "utmTerm" TEXT,
    "utmContent" TEXT,
    "clickIdType" TEXT,
    "referrerHost" TEXT,
    "landingPath" TEXT,
    "firstSeenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Acquisition_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "AnalyticsEvent" (
    "id" BIGSERIAL NOT NULL,
    "ts" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "name" TEXT NOT NULL,
    "eventId" TEXT,
    "visitorId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "userId" TEXT,
    "consented" BOOLEAN NOT NULL DEFAULT false,
    "isNewVisitor" BOOLEAN NOT NULL DEFAULT false,
    "isSessionStart" BOOLEAN NOT NULL DEFAULT false,
    "path" TEXT NOT NULL,
    "title" TEXT,
    "referrerHost" TEXT,
    "channel" TEXT,
    "utmSource" TEXT,
    "utmMedium" TEXT,
    "utmCampaign" TEXT,
    "utmTerm" TEXT,
    "utmContent" TEXT,
    "device" TEXT,
    "browser" TEXT,
    "os" TEXT,
    "country" TEXT,
    "engagementMs" INTEGER,
    "value" INTEGER,
    "props" JSONB,

    CONSTRAINT "AnalyticsEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Acquisition_channel_idx" ON "Acquisition"("channel");

-- CreateIndex
CREATE INDEX "Acquisition_utmSource_idx" ON "Acquisition"("utmSource");

-- CreateIndex
CREATE INDEX "Acquisition_utmCampaign_idx" ON "Acquisition"("utmCampaign");

-- CreateIndex
CREATE INDEX "AnalyticsEvent_ts_idx" ON "AnalyticsEvent"("ts");

-- CreateIndex
CREATE INDEX "AnalyticsEvent_name_ts_idx" ON "AnalyticsEvent"("name", "ts");

-- CreateIndex
CREATE INDEX "AnalyticsEvent_sessionId_idx" ON "AnalyticsEvent"("sessionId");

-- CreateIndex
CREATE INDEX "AnalyticsEvent_visitorId_ts_idx" ON "AnalyticsEvent"("visitorId", "ts");

-- CreateIndex
CREATE INDEX "AnalyticsEvent_userId_idx" ON "AnalyticsEvent"("userId");

-- AddForeignKey
ALTER TABLE "Acquisition" ADD CONSTRAINT "Acquisition_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
