import type { Page } from "@playwright/test";

import { expect, test } from "../fixtures";

type ExtensionGlobal = {
	chrome: {
		extension: { getViews: () => Window[] };
		offscreen: { closeDocument: () => Promise<void> };
	};
};

/** The hashed accounts that have a stored log. */
function storedLogs(page: Page): Promise<string[]> {
	return page.evaluate(async () => {
		const name = "humid-wallet-logs";
		const databases = await indexedDB.databases();

		// Opening a missing database would create an empty one before the wallet does.
		if (!databases.some((database) => database.name === name)) return [];

		const keys = await new Promise<IDBValidKey[]>((resolve, reject) => {
			const opened = indexedDB.open(name);

			opened.addEventListener("error", () => reject(opened.error));
			opened.addEventListener("success", () => {
				const read = opened.result.transaction("updates").objectStore("updates").getAllKeys();

				opened.result.close();
				read.addEventListener("error", () => reject(read.error));
				read.addEventListener("success", () => resolve(read.result));
			});
		});

		return [...new Set(keys.map((key) => (key as [string, string])[0]))];
	});
}

/** What the scanner asked the backend for since its document started. */
async function scannerRequests(page: Page): Promise<{ histories: number; transactions: number }> {
	const paths = await page.evaluate(() =>
		(globalThis as unknown as ExtensionGlobal).chrome.extension
			.getViews()
			.filter(({ location }) => location.pathname === "/src/offscreen.html")
			.flatMap(({ performance }) => performance.getEntriesByType("resource"))
			.map(({ name }) => new URL(name).pathname),
	);

	return {
		histories: paths.filter((path) => path.startsWith("/address/")).length,
		transactions: paths.filter((path) => path.startsWith("/tx/")).length,
	};
}

test("a restarted scanner reuses the stored wallet log, and removing the account deletes the log", async ({
	context,
	wallet,
}) => {
	await wallet.restore();

	const page = await wallet.home("Local regtest");

	await expect.poll(() => storedLogs(page)).toHaveLength(1);
	expect((await scannerRequests(page)).transactions).toBeGreaterThan(0);

	const [first] = await storedLogs(page);

	await context
		.serviceWorkers()[0]!
		.evaluate(() => (globalThis as unknown as ExtensionGlobal).chrome.offscreen.closeDocument());
	await page.getByRole("button", { name: "Refresh balances" }).click();
	await expect.poll(async () => (await scannerRequests(page)).histories).toBeGreaterThan(0);
	await expect(page.getByRole("button", { name: "Refresh balances" })).toBeEnabled();
	expect((await scannerRequests(page)).transactions).toBe(0);

	await page.getByRole("link", { name: "Settings" }).click();
	await page.getByRole("link", { name: "Add" }).click();
	await page.getByRole("button", { name: "Create account" }).click();
	await page.getByRole("link", { exact: true, name: "Home" }).click();
	await expect.poll(() => storedLogs(page)).toHaveLength(2);

	const second = (await storedLogs(page)).find((log) => log !== first);

	await page.getByRole("link", { name: "Settings" }).click();
	await page.getByRole("link", { name: "Open Account 2 settings" }).click();
	await page.getByRole("button", { name: "Remove account" }).click();
	await page.getByRole("button", { exact: true, name: "Remove" }).click();
	await expect(page.getByRole("link", { name: "Open Account 2 settings" })).toBeHidden();
	await expect(page.getByRole("link", { name: "Add" })).toBeVisible();

	expect(await storedLogs(page)).not.toContain(second);
});
