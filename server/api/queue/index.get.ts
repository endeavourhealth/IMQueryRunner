import { mysqlDb } from "~~/server/db/mysql";
import { jobTable } from "~~/server/db/mysql/schema";

import { SQL, and, desc, eq, gt, lte } from "drizzle-orm";
import * as z from "zod";

// The queue table offers page sizes up to 8 x 25, so 200 is the largest size the UI asks for
const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(200).default(25),
  date: z.date().optional(),
  jobId: z.coerce.number().int().min(1).optional()
});

export default defineEventHandler(async event => {
  // The session already carries the user id (the same id stored on each job), so no Casdoor round trip is needed
  const { user } = await requireAuth(event);
  // The list itself only needs the session cookie, but the Casdoor tokens can expire (or be lost on a restart) while the cookie is still valid.
  // Checking them here makes a stale session redirect to login on page load rather than on the first action that calls IMAPI.
  await getAccessToken(event);
  const query = await getValidatedQuery(event, querySchema.parse);
  const { size, date, jobId } = query;
  let page = query.page;

  const userId = user.id;

  // Jobs are listed newest (highest id) first, so the job's page follows from how many of the user's jobs are newer
  if (jobId) page = Math.floor((await mysqlDb.$count(jobTable, and(eq(jobTable.userId, userId), gt(jobTable.id, jobId)))) / size) + 1;

  const filters: SQL[] = [eq(jobTable.userId, userId)];
  if (date) filters.push(lte(jobTable.queueDate, date));

  const [totalCount, result] = await Promise.all([
    mysqlDb.$count(jobTable, eq(jobTable.userId, userId)),
    mysqlDb
      .select()
      .from(jobTable)
      .where(and(...filters))
      .orderBy(desc(jobTable.id))
      .offset((page - 1) * size)
      .limit(size)
  ]);

  return { result, totalCount, page };
});
