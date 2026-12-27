import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";

import { logger } from "@/core/logger";

import type { LwkWasmModule } from "../loadLwkWasm";
import type { WalletLogStorage } from "./WalletLog";

const DB_NAME = "humid-wallet-logs";
const STORE = "updates";

/** The wallet logs on disk, each update encrypted to its account's descriptor, so a browser restart does not refetch the whole history. */
export class StoredWalletLogs {
	#db: Promise<IDBDatabase> | null = null;
	#writes: Promise<void> = Promise.resolve();

	/** None where the context has no IndexedDB. */
	static open(): StoredWalletLogs | undefined {
		return typeof indexedDB === "undefined" ? undefined : new StoredWalletLogs();
	}

	/** Entries are keyed by a hash of the log key, so the database names no descriptor. */
	forLog(lwk: LwkWasmModule, logKey: string, descriptor: string): WalletLogStorage {
		const id = bytesToHex(sha256(utf8ToBytes(logKey)));
		const walletDescriptor = new lwk.WolletDescriptor(descriptor);

		return {
			load: async () => {
				const entries = await this.#read(id);

				return new Map(
					entries.map(([key, entry]) => {
						const update = lwk.Update.deserializeDecryptedBase64(entry, walletDescriptor);

						try {
							return [key, update.serialize()];
						} finally {
							update.free();
						}
					}),
				);
			},
			save: (changes, { replace }) => {
				const saved = [...changes];

				void this.#write((store) => {
					if (replace) store.delete(entriesOf(id));

					for (const [key, bytes] of saved) {
						if (bytes === null) {
							store.delete([id, key]);
							continue;
						}

						const update = new lwk.Update(bytes);

						try {
							store.put(update.serializeEncryptedBase64(walletDescriptor), [id, key]);
						} finally {
							update.free();
						}
					}
				});
			},
		};
	}

	clear(): Promise<void> {
		return this.#write((store) => store.clear());
	}

	#database(): Promise<IDBDatabase> {
		if (!this.#db) {
			const request = indexedDB.open(DB_NAME, 1);

			request.addEventListener("upgradeneeded", () => request.result.createObjectStore(STORE));
			this.#db = resultOf(request);
		}

		return this.#db;
	}

	async #read(id: string): Promise<[string, string][]> {
		await this.#writes;

		const store = (await this.#database()).transaction(STORE, "readonly").objectStore(STORE);
		const [keys, entries] = await Promise.all([
			resultOf(store.getAllKeys(entriesOf(id))),
			resultOf(store.getAll(entriesOf(id))),
		]);

		return keys.map((key, index) => [(key as [string, string])[1], entries[index] as string]);
	}

	/** Each change is one transaction, in the order requested. */
	#write(change: (store: IDBObjectStore) => void): Promise<void> {
		this.#writes = this.#writes
			.then(async () => {
				const transaction = (await this.#database()).transaction(STORE, "readwrite");

				change(transaction.objectStore(STORE));

				await completionOf(transaction);
			})
			.catch((error: unknown) => {
				logger.warn("[liquid-sync] Could not store the wallet log", { error: String(error) });
			});

		return this.#writes;
	}
}

function entriesOf(id: string): IDBKeyRange {
	// Arrays sort after strings, so `[id, []]` bounds every string key under the id.
	return IDBKeyRange.bound([id, ""], [id, []]);
}

function resultOf<T>(request: IDBRequest<T>): Promise<T> {
	return new Promise((resolve, reject) => {
		request.addEventListener("success", () => resolve(request.result));
		request.addEventListener("error", () => reject(request.error));
	});
}

function completionOf(transaction: IDBTransaction): Promise<void> {
	return new Promise((resolve, reject) => {
		transaction.addEventListener("complete", () => resolve());
		transaction.addEventListener("abort", () => reject(transaction.error));
	});
}
