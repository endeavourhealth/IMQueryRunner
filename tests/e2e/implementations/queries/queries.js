/* globals gauge */

const { expect } = require("@playwright/test");
const assert = require("node:assert");
const { pw } = require("../playwright");

async function jobRow() {
  const job = await pw.job;
  assert.ok(job && job.name, "No job was queued in this scenario");
  const table = pw.page.locator('[data-testid="job-table"]');
  const allRows = table.locator("tr");
  const rowsMatchingJobName = allRows.filter({ has: pw.page.getByRole("cell", { name: job.name, exact: true }) });
  const firstMatch = rowsMatchingJobName.first();
  return firstMatch;
}

const TERMINAL_STATUSES = ["COMPLETED", "ERRORED", "CANCELLED"];
// Must stay below gauge's per-step test_timeout (40000ms in env/default)
const STATUS_TIMEOUT = Number.parseInt(process.env.job_timeout || "35000");

// The queue table only updates on refresh, so keep refreshing until this job's row reaches a terminal status
async function terminalJobRow() {
  const deadline = Date.now() + STATUS_TIMEOUT;
  const row = await jobRow();
  let status;
  while (true) {
    await row.waitFor({ state: "visible" });
    status = await row.locator('[data-testid="job-status"]').getAttribute("data-status");
    if (TERMINAL_STATUSES.includes(status) || Date.now() >= deadline) break;
    await pw.page.waitForTimeout(2000);
    await pw.page.getByRole("button", { name: "Refresh", exact: true }).click();
    await expect(pw.page.locator(".p-datatable-loading-icon")).toBeHidden({ timeout: 10000 });
  }
  assert.ok(TERMINAL_STATUSES.includes(status), `Job still "${status}" in the queue after ${STATUS_TIMEOUT}ms`);
  return { row, status };
}

async function openResults() {
  const { row } = await terminalJobRow();
  // Results are opened from the job's query rows, which only render once the job row is expanded; the job's query is the first row under it
  const queryRow = row.locator("xpath=following-sibling::tr[1]");
  // A queue refresh can re-render the rows mid-click, so retry the whole sequence
  await expect(async () => {
    if ((await row.getAttribute("aria-expanded")) !== "true") {
      await row.locator(".p-treetable-node-toggle-button").click({ timeout: 5000 });
    }
    await queryRow.locator('[data-testid="view-query-results-button"]').click({ timeout: 5000 });
    await pw.page.waitForURL(/\/results\//, { timeout: 5000 });
  }).toPass({ timeout: 25000 });
}

async function expectTotalResults(total) {
  await expect(pw.page.locator(".p-datatable-header"), `Expected "Total results: ${total}"`).toContainText(`Total results: ${total}`, {
    timeout: 10000
  });
}

step("Open results page", async () => {
  await openResults();
});

step("Check total results equal <total>", async total => {
  await expectTotalResults(total.trim());
});

step("Check results for <count>", async count => {
  const expectedCount = count ? count.trim() : "";
  if (expectedCount) {
    await openResults();
    await expectTotalResults(expectedCount);
    await pw.page.getByRole("button", { name: "Back to queue" }).click();
  } else {
    const { row, status: statusText } = await terminalJobRow();

    if (statusText === "ERRORED") {
      await row.locator('[data-testid="show-error-button"]').click();
      await pw.page.waitForTimeout(2000);
      assert.fail(`Query ERRORED`);
    }

    assert.strictEqual(statusText, "COMPLETED", `Expected job status "COMPLETED" but got "${statusText}"`);
  }
});
