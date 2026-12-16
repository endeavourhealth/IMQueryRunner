import { z } from "zod";

export const indicatorResultSchema = z.object({
  id: z.number().int().optional(),
  queryIri: z.string(),
  queryResultSetId: z.number().int(),
  searchDate: z.date().optional(),
  achievementDate: z.date().optional(),
  startTime: z.date(),
  endTime: z.date().optional(),
  startOfDaySnapshot: z.boolean(),
  persistent: z.boolean(),
  useStartOfDaySnapshot: z.boolean(),
  version: z.number().int()
});
export type IndicatorResult = z.infer<typeof indicatorResultSchema>;
