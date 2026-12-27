import { logger } from "@/core/logger";

import type { LwkWasmModule } from "../loadLwkWasm";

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

/**
 * An account's wallet together with the ordered LWK updates that build it from empty.
 * LWK keeps the updates: it folds tip-only updates together and merges a long log into one update.
 */
export class WalletLog {
	readonly #createWollet: (store: LwkUpdatesStore) => LwkWollet;
	readonly #updates = new Map<string, Uint8Array>();
	#running: Promise<void> | null = null;
	#wollet: LwkWollet;

	constructor(createWollet: (store: LwkUpdatesStore) => LwkWollet) {
		this.#createWollet = createWollet;
		this.#wollet = this.#build();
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
		return [...this.#updates.values()];
	}

	get wollet(): LwkWollet {
		return this.#wollet;
	}

	/** A scan requested while another runs shares that scan, since two updates computed on one state cannot both apply. */
	sync(scan: Scan): Promise<void> {
		this.#running ??= this.#scanOnce(scan).finally(() => {
			this.#running = null;
		});

		return this.#running;
	}

	async #scanOnce(scan: Scan): Promise<void> {
		const update = await scan(this.#wollet);

		if (!update) return;

		try {
			this.#wollet.applyUpdate(update);
		} catch (error) {
			if (this.#updates.size === 0) throw error;

			// LWK refuses a tip below the wallet's, as after a regtest node starts over.
			logger.warn("[liquid-sync] Dropped a wallet log that no longer follows the chain", {
				error: String(error),
			});
			this.#updates.clear();
			this.#wollet = this.#build();
			await this.#scanOnce(scan);
		} finally {
			update.free();
		}
	}

	#build(): LwkWollet {
		return this.#createWollet({
			get: (key) => this.#updates.get(key) ?? null,
			isPersisted: () => false,
			// LWK passes a view into wasm memory, which a later call may overwrite.
			put: (key, value) => this.#updates.set(key, value.slice()),
			remove: (key) => this.#updates.delete(key),
		});
	}
}
