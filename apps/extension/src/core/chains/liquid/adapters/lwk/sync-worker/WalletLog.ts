import { logger } from "@/core/logger";

import type { LwkWasmModule } from "../loadLwkWasm";
import { FreshScan, type FreshScanTiming } from "./FreshScan";

type LwkWollet = InstanceType<LwkWasmModule["Wollet"]>;
type LwkUpdate = InstanceType<LwkWasmModule["Update"]>;
type Scan = (wollet: LwkWollet) => Promise<LwkUpdate | undefined>;

/** The store LWK's `WolletBuilder.withExperimentalStore` writes updates to, keyed by index. */
export type LwkUpdatesStore = {
	get: (key: string) => Uint8Array | null;
	isPersisted: () => boolean;
	put: (key: string, value: Uint8Array) => void;
	remove: (key: string) => void;
};

type Log = { updates: Map<string, Uint8Array>; wollet: LwkWollet };

/**
 * An account's wallet together with the ordered LWK updates that build it from empty.
 * LWK keeps the updates: it folds tip-only updates together and merges a long log into one update.
 */
export class WalletLog {
	readonly #createWollet: (store: LwkUpdatesStore) => LwkWollet;
	readonly #fresh: FreshScan;
	#log: Log;

	constructor(createWollet: (store: LwkUpdatesStore) => LwkWollet, timing: FreshScanTiming) {
		this.#createWollet = createWollet;
		this.#fresh = new FreshScan(timing);
		this.#log = this.#emptyLog();
	}

	/** Each update applies only to the state it was computed on, so an empty wallet takes the log in order. */
	static replay(lwk: LwkWasmModule, updates: readonly Uint8Array[], wollet: LwkWollet): void {
		for (const bytes of updates) {
			const update = new lwk.Update(bytes);

			try {
				wollet.applyUpdate(update);
			} finally {
				update.free();
			}
		}
	}

	/** LWK adds updates in index order, which the map keeps. */
	get updates(): Uint8Array[] {
		return [...this.#log.updates.values()];
	}

	get wollet(): LwkWollet {
		return this.#log.wollet;
	}

	expire(): void {
		this.#fresh.expire();
	}

	/** A scan requested while another runs shares that scan, since two updates computed on one state cannot both apply. */
	sync(scan: Scan, options?: { force?: boolean }): Promise<void> {
		return this.#fresh.run(() => this.#extend(this.#log, scan), options);
	}

	async #extend(log: Log, scan: Scan): Promise<void> {
		const update = await scan(log.wollet);

		try {
			if (update) log.wollet.applyUpdate(update);
		} catch (error) {
			if (log.updates.size === 0) throw error;

			// LWK refuses a tip below the wallet's, as after a regtest node starts over.
			logger.warn("[liquid-sync] Replacing a wallet log that no longer follows the chain", {
				error: String(error),
			});

			return await this.#extend(this.#emptyLog(), scan);
		} finally {
			update?.free();
		}

		this.#log = log;
	}

	#emptyLog(): Log {
		const updates: Log["updates"] = new Map();

		return {
			updates,
			wollet: this.#createWollet({
				get: (key) => updates.get(key) ?? null,
				isPersisted: () => false,
				// LWK passes a view into wasm memory, which a later call may overwrite.
				put: (key, value) => updates.set(key, value.slice()),
				remove: (key) => updates.delete(key),
			}),
		};
	}
}
