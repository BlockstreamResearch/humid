import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";

import { lwk } from "../lwkWasmForTests";
import { WalletLog, type WalletLogStorage } from "./WalletLog";

const FIXTURES = new URL(
	"../../../../../../../../../lwk/lwk_wasm/test_data/update_with_mnemonic/",
	import.meta.url,
);

const TIMING = { freshMs: 0, limitMs: 1_000, staleMs: 0, tooSlow: () => new Error("too slow") };

const fixture = async (name: string) => (await readFile(new URL(name, FIXTURES), "utf8")).trim();

function memoryStorage(initial: [string, Uint8Array][] = []) {
	const entries = new Map(initial);
	const storage: WalletLogStorage = {
		load: async () => new Map(entries),
		save: (changes, { replace }) => {
			if (replace) entries.clear();

			for (const [key, update] of changes) {
				if (update) entries.set(key, update);
				else entries.delete(key);
			}
		},
	};

	return { entries, storage };
}

async function fixtureWallet(storage?: WalletLogStorage) {
	const network = lwk.Network.testnet();
	const descriptor = new lwk.WolletDescriptor(await fixture("descriptor.txt"));
	const update = await fixture("update_serialized_encrypted.txt");

	return {
		emptyWollet: () => new lwk.Wollet(network, descriptor),
		log: new WalletLog(
			(store) => new lwk.WolletBuilder(network, descriptor).withExperimentalStore(store).build(),
			{ storage, timing: TIMING },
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

	test("a log that refuses the next update is replaced by a scan from empty", async () => {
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

	test("a log stays when the scan that replaces it fails", async () => {
		const { log, update } = await fixtureWallet();

		await log.sync(async () => update());
		const status = log.wollet.status();

		await expect(
			log.sync(async (wollet) => {
				if (wollet.neverScanned()) throw new Error("rate limited");

				return update();
			}),
		).rejects.toThrow("rate limited");

		expect(log.updates).toHaveLength(1);
		expect(log.wollet.status()).toBe(status);
	});

	test("a stored log is restored before the first scan", async () => {
		const { entries, storage } = memoryStorage();
		const before = await fixtureWallet(storage);

		await before.log.sync(async () => before.update());

		const after = await fixtureWallet(storage);
		const fromEmpty: boolean[] = [];

		await after.log.sync(async (wollet) => {
			fromEmpty.push(wollet.neverScanned());

			return undefined;
		});

		expect(fromEmpty).toEqual([false]);
		expect(after.log.wollet.status()).toBe(before.log.wollet.status());
		expect([...entries.values()]).toEqual(after.log.updates);
	});

	test.each([
		["that does not replay", "000000000000", new Uint8Array([1, 2, 3])],
		["with its start missing", "000000000001", new Uint8Array([1, 2, 3])],
	])("a stored log %s is scanned again from empty", async (_, key, bytes) => {
		const { storage } = memoryStorage([[key, bytes]]);
		const { emptyWollet, log, update } = await fixtureWallet(storage);

		await log.sync(async () => update());

		const replayed = emptyWollet();

		WalletLog.replay(lwk, log.updates, replayed);

		expect(replayed.status()).toBe(log.wollet.status());
	});

	test("a log that replaces another replaces the stored one too", async () => {
		const { entries, storage } = memoryStorage();
		const { log, update } = await fixtureWallet(storage);

		await log.sync(async () => update());
		entries.set("000000000001", new Uint8Array([1, 2, 3]));
		await log.sync(async () => update());

		expect([...entries.values()]).toEqual(log.updates);
	});

	test("a forgotten log stores nothing when its scan ends", async () => {
		const { entries, storage } = memoryStorage();
		const { log, update } = await fixtureWallet(storage);

		await log.sync(async () => {
			log.forget();

			return update();
		});

		expect(entries.size).toBe(0);
	});
});
