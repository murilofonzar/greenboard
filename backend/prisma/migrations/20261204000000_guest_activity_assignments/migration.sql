ALTER TABLE "Activity"
ADD COLUMN "guestNames" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "guestNameKeys" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "Submission"
ADD COLUMN "guestNameKey" TEXT,
ADD COLUMN "guestResultHash" TEXT;

CREATE UNIQUE INDEX "Submission_guestResultHash_key" ON "Submission"("guestResultHash");
CREATE UNIQUE INDEX "Submission_activityId_guestGrade_guestNameKey_key"
ON "Submission"("activityId", "guestGrade", "guestNameKey");
