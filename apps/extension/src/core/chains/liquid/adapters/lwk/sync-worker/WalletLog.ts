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

type Updates = Map<string, Uint8Array>;

/** Updates LWK wrote, or removed as null, since the last save. */
type Changes = Map<string, Uint8Array | null>;

type Log = { changes: Changes; updates: Updates; wollet: LwkWollet };

/** Where a log is kept between browser restarts. */
export type WalletLogStorage = {
	load: () => Promise<Updates>;
	/** Saves the changes together, in place of the whole stored log when replacing. */
	save: (changes: Changes, options: { replace: boolean }) => void;
};

export type WalletLogOptions = { storage?: WalletLogStorage; timing: FreshScanTiming };

/**
 * An account's wallet together with the ordered LWK updates that build it from empty.
 * LWK keeps the updates: it folds tip-only updates together and merges a long log into one update.
 */
export class WalletLog {
	readonly #createWollet: (store: LwkUpdatesStore) => LwkWollet;
	readonly #fresh: FreshScan;
	#log: Log;
	#restored = false;
	#storage: WalletLogStorage | undefined;

	constructor(
		createWollet: (store: LwkUpdatesStore) => LwkWollet,
		{ storage, timing }: WalletLogOptions,
	) {
		this.#createWollet = createWollet;
		this.#fresh = new FreshScan(timing);
		this.#log = this.#build();
		this.#storage = storage;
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

	/** A scan still running stores nothing after this. */
	forget(): void {
		this.#storage = undefined;
	}

	/** A scan requested while another runs shares that scan, since two updates computed on one state cannot both apply. */
	sync(scan: Scan, options?: { force?: boolean }): Promise<void> {
		return this.#fresh.run(async () => {
			await this.#restore();
			await this.#extend(this.#log, scan);
		}, options);
	}

	async #restore(): Promise<void> {
		if (this.#restored || !this.#storage) return;

		this.#restored = true;

		try {
			const stored = await this.#storage.load();
			// LWK reads the log up to the first missing index.
			const unbroken = [...stored].filter(([key], index) => Number(key) === index);

			this.#log = this.#build(new Map(unbroken));
		} catch (error) {
			logger.warn("[liquid-sync] Dropped a stored wallet log that does not replay", {
				error: String(error),
			});
			this.#storage?.save(new Map(), { replace: true });
		}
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

			return await this.#extend(this.#build(), scan);
		} finally {
			update?.free();
		}

		if (log.changes.size > 0) this.#storage?.save(log.changes, { replace: log !== this.#log });

		log.changes.clear();
		this.#log = log;
	}

	#build(updates: Updates = new Map()): Log {
		const changes: Changes = new Map();

		return {
			changes,
			updates,
			wollet: this.#createWollet({
				get: (key) => updates.get(key) ?? null,
				// Updates stay in clear, since readers replay them; the storage encrypts what reaches the disk.
				isPersisted: () => false,
				put: (key, value) => {
					// LWK passes a view into wasm memory, which a later call may overwrite.
					const update = value.slice();

					updates.set(key, update);
					changes.set(key, update);
				},
				remove: (key) => {
					updates.delete(key);
					changes.set(key, null);
				},
			}),
		};
	}
}
