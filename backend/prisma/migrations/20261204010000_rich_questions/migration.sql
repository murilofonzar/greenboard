ALTER TABLE "Question"
ADD COLUMN "position" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "multipleSelection" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "correctOptions" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
ADD COLUMN "optionImageUrls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "optionAudioUrls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

WITH ordered AS (
  SELECT "id", ROW_NUMBER() OVER (PARTITION BY "activityId" ORDER BY ctid) - 1 AS position
  FROM "Question"
)
UPDATE "Question" SET "position" = ordered.position
FROM ordered WHERE "Question"."id" = ordered."id";

ALTER TABLE "Submission" ADD COLUMN "selectedOptions" JSONB;
