import type { Page } from "@playwright/test";

import { expect, test } from "../fixtures";
import { type ChainTransaction, confirmedTransaction } from "./esplora";

async function receiveAddress(page: Page, tab: "Confidential" | "Explicit"): Promise<string> {
	await page.getByRole("link", { name: "Receive" }).click();
	await page.getByRole("tab", { name: tab }).click();

	const address = await page.getByText(tab === "Explicit" ? /^ert1/ : /^el1/).innerText();

	await page.getByRole("link", { name: "Back" }).click();

	return address;
}

async function send(
	page: Page,
	recipient: string,
	amount: string,
): Promise<{ sent: ChainTransaction; shown: string }> {
	await page.getByRole("link", { name: "Send" }).click();
	await page.getByLabel("Recipient address").fill(recipient);

	if (amount === "Max") {
		await page.getByRole("button", { name: "Max" }).click();
		await expect(page.getByLabel("Amount")).not.toHaveValue("");
	} else {
		await page.getByLabel("Amount").fill(amount);
	}

	await page.getByRole("button", { name: "Continue" }).click();

	const title = await page.getByRole("heading", { name: /^Send [\d.,]+ / }).innerText();

	await page.getByRole("button", { exact: true, name: "Send" }).click();
	await expect(page.getByRole("heading", { name: "Transaction sent" })).toBeVisible();

	const txid = await page.getByText(/^[0-9a-f]{64}$/).innerText();

	await page.getByRole("button", { exact: true, name: "Done" }).click();

	return { sent: await confirmedTransaction(txid), shown: title.split(" ")[1]! };
}

const spentAmounts = ({ vin }: ChainTransaction) => vin.map(({ prevout }) => prevout.value);

test("explicit coins cover what confidential ones cannot, and sending all takes both to either address", async ({
	wallet,
}) => {
	await wallet.restore();

	const page = await wallet.home("Local regtest");
	const confidential = await receiveAddress(page, "Confidential");
	const explicit = await receiveAddress(page, "Explicit");

	await send(page, explicit, "600");

	const { sent: short } = await send(page, explicit, "500");

	expect(spentAmounts(short)).toContain(600e8);

	const { sent: all, shown } = await send(page, confidential, "Max");

	expect(spentAmounts(all)).toContain(500e8);
	expect(all.vout).toHaveLength(2);

	await page.getByRole("button", { name: "Refresh balances" }).click();
	await page.getByRole("link", { name: "Send" }).click();
	await expect(page.getByText(`Balance: ${shown} `)).toBeVisible();
	await page.getByRole("link", { name: "Back" }).click();

	const { sent: toExplicit, shown: explicitShown } = await send(page, explicit, "Max");

	expect(toExplicit.vout.map(({ value }) => value)).toEqual(
		expect.arrayContaining([
			Math.round(Number(explicitShown.replaceAll(",", "")) * 1e8),
			undefined,
		]),
	);
	expect(toExplicit.vout).toHaveLength(3);
});
