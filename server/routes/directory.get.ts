import * as z from "zod";

const DEFAULT_URL = "https://im.endhealth.co.uk";

const querySchema = z.object({ iri: z.string().optional() });

export default defineEventHandler(async event => {
  const { iri } = await getValidatedQuery(event, querySchema.parse);
  const url = (useRuntimeConfig(event).imDirectoryUrl || DEFAULT_URL).replace(/\/+$/, "");
  return sendRedirect(event, iri ? `${url}/#/directory/folder/${encodeURIComponent(iri)}` : `${url}/#/`);
});
