import type {
	LiquidActivityEntry,
	LiquidAssetBalance,
	LiquidUtxoSnapshot,
} from "../../../application/backends/LiquidWalletBackend";
import type { LiquidChainRecord } from "../../../chains/LiquidChainRecord";

export type ExpireScansInput = { chain: LiquidChainRecord; descriptor: string };

export type ScanInput = {
	chain: LiquidChainRecord;
	descriptor: string;
	/** Scans even when the last scan is still fresh, for a refresh asked for by hand. */
	force?: boolean;
};

/** The ordered LWK updates that build the account's wallet from empty. */
export type ScanResult = { updates: Uint8Array[] };

export type ScanAndReadResult = {
	assets: LiquidAssetBalance[];
	utxos: LiquidUtxoSnapshot[];
};

export type ReadActivityInput = ScanInput & {
	cursor: string | null;
	limit: number;
	rawAssetId: string | null;
};

export type ActivityPageResult = {
	items: LiquidActivityEntry[];
	nextCursor: string | null;
};

/** Runs the Liquid scans, in the offscreen document where there is one. */
export type SyncWorkerClient = {
	expireScans: (input: ExpireScansInput) => Promise<void>;
	/** Drops every account's wallet log, for when accounts are removed. */
	forgetScans: () => Promise<void>;
	readActivity: (input: ReadActivityInput) => Promise<ActivityPageResult>;
	scan: (input: ScanInput) => Promise<ScanResult>;
	scanAndRead: (input: ScanInput) => Promise<ScanAndReadResult>;
};
