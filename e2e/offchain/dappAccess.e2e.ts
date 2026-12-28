import type { Page } from "@playwright/test";

import { expect, test } from "../fixtures";

test.beforeEach(async ({ wallet }) => {
	await wallet.restore();
});

test("a dapp connects once the wallet approves", async ({ dapp }) => {
	await dapp.connect();
});

test("a connection offers reading addresses without a prompt", async ({ dapp, wallet }) => {
	const confirmation = wallet.nextConfirmation();

	await dapp.page.getByRole("button", { name: "Connect wallet" }).click();
	await dapp.page.getByText("Humid Extension").click();

	await expect((await confirmation).permission(/view addresses/i)).toBeChecked();
});

test("a rejected connection reaches the dapp as a failure", async ({ dapp, wallet }) => {
	const confirmation = wallet.nextConfirmation();

	await dapp.page.getByRole("button", { name: "Connect wallet" }).click();
	await dapp.page.getByText("Humid Extension").click();
	await (await confirmation).reject();

	await expect(dapp.page.getByText("Couldn't connect")).toBeVisible();
	await expect(dapp.page.getByRole("button", { name: "Connect wallet" })).toBeEnabled();
});

test("a locked wallet answers a dapp's read without opening a window", async ({
	context,
	dapp,
	wallet,
}) => {
	await dapp.connect();
	await wallet.lock();

	const opened = context.waitForEvent("page", { timeout: 3000 }).then(
		(page) => page.url(),
		() => null,
	);
	const read = dapp.page.evaluate(() =>
		(window as unknown as { humid: { request: (request: unknown) => Promise<unknown> } }).humid
			.request({
				method: "wallet_invokeMethod",
				params: {
					request: { method: "getBalance" },
					scope: "bip122:00902a6b70c2ca83b5d9c815d96a0e2f",
				},
			})
			.then(
				() => "answered",
				(error: { code?: number }) => error.code,
			),
	);

	expect(await read).toBe(4900);
	expect(await opened).toBeNull();
});

test("only connected dapps hear wallet events, up to the end of their session", async ({
	context,
	dapp,
	wallet,
}) => {
	await context.route("https://other.example/", (route) =>
		route.fulfill({ body: "<html></html>", contentType: "text/html" }),
	);

	const stranger = await context.newPage();

	await stranger.goto("https://other.example/");
	await dapp.connect();

	const heardByDapp = await recordEvents(dapp.page);
	const heardByStranger = await recordEvents(stranger);

	await wallet.disconnectDapp("localhost:5199");
	await expect.poll(heardByDapp).toEqual(["wallet_sessionChanged"]);

	await dapp.connect();
	await wallet.lock();
	await expect.poll(heardByDapp).toEqual(["wallet_sessionChanged", "accountsChanged"]);
	expect(await heardByStranger()).toEqual([]);
});

test("a dapp proves an identity on its own site only", async ({ context, dapp, wallet }) => {
	await dapp.connect();

	const windows = context.pages().length;
	const refused = await dapp.page.evaluate(() =>
		(window as unknown as { humid: { request: (request: unknown) => Promise<unknown> } }).humid
			.request({
				method: "wallet_invokeMethod",
				params: {
					request: {
						method: "signIdentity",
						params: {
							challenge: "00".repeat(32),
							curve: "nist256p1",
							identity: "https://bank.example/login",
						},
					},
					scope: "bip122:a771da8e52ee6ad581ed1e9a99825e5b",
				},
			})
			.then(
				() => "signed",
				(error: { data?: { reason?: string } }) => error.data?.reason,
			),
	);

	expect(refused).toBe("identity_origin_mismatch");
	expect(context.pages()).toHaveLength(windows);

	const confirmation = wallet.nextConfirmation();

	await dapp.page.getByRole("button", { name: "Prove identity" }).click();
	await dapp.page.getByRole("dialog").getByRole("button", { name: "Prove identity" }).click();
	await (await confirmation).approve("Sign");
	await expect(dapp.page.getByText("Identity proven")).toBeVisible();
});

async function recordEvents(page: Page): Promise<() => Promise<string[]>> {
	const heard = await page.evaluateHandle(() => {
		const events: string[] = [];
		const { humid } = window as unknown as {
			humid: { on: (input: { event: string; listener: () => void }) => void };
		};

		for (const event of ["accountsChanged", "wallet_sessionChanged"]) {
			humid.on({ event, listener: () => events.push(event) });
		}

		return events;
	});

	return () => heard.jsonValue();
}
