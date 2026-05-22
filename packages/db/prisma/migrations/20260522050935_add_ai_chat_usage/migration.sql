-- CreateTable
CREATE TABLE "ai_chat_usage_daily" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "periodDate" TEXT NOT NULL,
    "promptTokens" INTEGER NOT NULL DEFAULT 0,
    "completionTokens" INTEGER NOT NULL DEFAULT 0,
    "totalTokens" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ai_chat_usage_daily_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ai_chat_usage_event" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "model" TEXT,
    "promptTokens" INTEGER NOT NULL,
    "completionTokens" INTEGER NOT NULL,
    "totalTokens" INTEGER NOT NULL,
    "finishReason" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ai_chat_usage_event_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "ai_chat_usage_daily_userId_idx" ON "ai_chat_usage_daily"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ai_chat_usage_daily_userId_periodDate_key" ON "ai_chat_usage_daily"("userId", "periodDate");

-- CreateIndex
CREATE INDEX "ai_chat_usage_event_userId_createdAt_idx" ON "ai_chat_usage_event"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "ai_chat_usage_event_requestId_idx" ON "ai_chat_usage_event"("requestId");
