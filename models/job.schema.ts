import { JobStatus } from "~~/enums";

import { type QueryRequest, QueryRequestSchema } from "@endeavour/vue-library";

import * as z from "zod";

export const jobSchema = z.object({
  id: z.number().int(),
  jobName: z.string(),
  queryRequests: z.array(QueryRequestSchema),
  startOfDaySnapshot: z.boolean(),
  persistent: z.boolean(),
  useStartOfDaySnapshot: z.boolean(),
  userId: z.string(),
  queueDate: z.date(),
  runDate: z.date().nullable().optional(),
  finishDate: z.date().nullable().optional(),
  status: z.enum(JobStatus),
  error: z.any().optional()
});

export interface Job {
  id: number;
  jobName: string;
  queryRequests: QueryRequest[];
  startOfDaySnapshot: boolean;
  persistent: boolean;
  useStartOfDaySnapshot: boolean;
  userId: string;
  queueDate: Date;
  runDate?: Date | null;
  finishDate?: Date | null;
  status: JobStatus;
  error?: any;
}
// export type Job = z.infer<typeof jobSchema>;
