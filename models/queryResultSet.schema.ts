import { z } from "zod";

export const queryResultSetSchema = z.object({
  id: z.number().int().optional(),
  startOfDaySnapshot: z.boolean(),
  persistent: z.boolean(),
  useStartOfDaySnapshot: z.boolean(),
  userId: z.string(),
  startTime: z.date(),
  endTime: z.date().optional(),
  queryIri: z.string(),
  searchDate: z.date().optional(),
  achievementDate: z.date().optional(),
  jobId: z.number().int()
});
export type QueryResultSet = z.infer<typeof queryResultSetSchema>;
