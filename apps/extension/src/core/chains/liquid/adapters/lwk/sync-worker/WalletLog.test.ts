import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";

import { lwk } from "../lwkWasmForTests";
import { WalletLog } from "./WalletLog";

const FIXTURES = new URL(
	"../../../../../../../../../lwk/lwk_wasm/test_data/update_with_mnemonic/",
	import.meta.url,
);

const fixture = async (name: string) => (await readFile(new URL(name, FIXTURES), "utf8")).trim();

async function fixtureWallet() {
	const network = lwk.Network.testnet();
	const descriptor = new lwk.WolletDescriptor(await fixture("descriptor.txt"));
	const update = await fixture("update_serialized_encrypted.txt");

	return {
		emptyWollet: () => new lwk.Wollet(network, descriptor),
		log: new WalletLog((store) =>
			new lwk.WolletBuilder(network, descriptor).withExperimentalStore(store).build(),
		),
		update: () => lwk.Update.deserializeDecryptedBase64(update, descriptor),
	};
}

describe("WalletLog", () => {
	test("replaying the updates onto an empty wallet gives the same wallet state", async () => {
		const { emptyWollet, log, update } = await fixtureWallet();

		await log.sync(async () => update());

		const replayed = emptyWollet();
		const empty = replayed.status();

		WalletLog.replay(lwk, log.updates, replayed);

		expect(replayed.status()).not.toBe(empty);
		expect(replayed.status()).toBe(log.wollet.status());
	});

	test("scans requested together share one scan", async () => {
		const { log, update } = await fixtureWallet();
		let scans = 0;
		const scan = async () => {
			scans += 1;

			return update();
		};

		await Promise.all([log.sync(scan), log.sync(scan)]);

		expect(scans).toBe(1);
	});

	test("a log that refuses the next update is dropped and scanned again from empty", async () => {
		const { log, update } = await fixtureWallet();
		const fromEmpty: boolean[] = [];
		// The update is computed on an empty wallet, so the filled one refuses the second copy.
		const scan = async (wollet: typeof log.wollet) => {
			fromEmpty.push(wollet.neverScanned());

			return update();
		};

		await log.sync(scan);
		const status = log.wollet.status();
		await log.sync(scan);

		expect(fromEmpty).toEqual([true, false, true]);
		expect(log.updates).toHaveLength(1);
		expect(log.wollet.status()).toBe(status);
	});
});
