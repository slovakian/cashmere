-- CreateTable
CREATE TABLE "job" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "wageType" TEXT NOT NULL,
    "hourlyRateMinor" INTEGER,
    "annualSalaryMinor" INTEGER,
    "annualHours" INTEGER,
    "currency" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "job_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "work_session" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "startedAt" DATETIME NOT NULL,
    "endedAt" DATETIME,
    "note" TEXT,
    "wageTypeSnapshot" TEXT NOT NULL,
    "hourlyRateMinorSnapshot" INTEGER NOT NULL,
    "currencySnapshot" TEXT NOT NULL,
    "homeCountrySnapshot" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "work_session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "work_session_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "job" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "work_session_break" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workSessionId" TEXT NOT NULL,
    "startedAt" DATETIME NOT NULL,
    "endedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "work_session_break_workSessionId_fkey" FOREIGN KEY ("workSessionId") REFERENCES "work_session" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "job_userId_idx" ON "job"("userId");

-- CreateIndex
CREATE INDEX "work_session_userId_idx" ON "work_session"("userId");

-- CreateIndex
CREATE INDEX "work_session_jobId_idx" ON "work_session"("jobId");

-- CreateIndex
CREATE INDEX "work_session_userId_startedAt_idx" ON "work_session"("userId", "startedAt");

-- CreateIndex
CREATE INDEX "work_session_break_workSessionId_idx" ON "work_session_break"("workSessionId");

-- CreateIndex (partial unique: at most one active job per user)
CREATE UNIQUE INDEX "job_user_active_unique" ON "job"("userId") WHERE "isActive" = 1;
