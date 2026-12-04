import { Prisma } from '@prisma/client';

export const activityRelations = {
  questions: { orderBy: { position: 'asc' } },
  wordSearch: true,
  media: { orderBy: { order: 'asc' } },
} satisfies Prisma.ActivityInclude;
