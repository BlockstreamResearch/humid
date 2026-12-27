import type {
	LiquidActivityPage,
	LiquidWalletSnapshot,
} from "../../../application/backends/LiquidWalletBackend";
import type { LiquidChainRecord } from "../../../chains/LiquidChainRecord";

export type ExpireScansInput = { chain: LiquidChainRecord; descriptor: string };

export type ScanInput = {
	chain: LiquidChainRecord;
	descriptor: string;
	/** Scans even when the last scan is still fresh, for a refresh asked for by hand. */
	force?: boolean;
};

export type ReadActivityInput = ScanInput & {
	cursor: string | null;
	limit: number;
	rawAssetId: string | null;
};

/** Runs the Liquid scans, in the offscreen document where there is one. */
export type SyncWorkerClient = {
	expireScans: (input: ExpireScansInput) => Promise<void>;
	/** Drops every account's wallet log, for when accounts are removed. */
	forgetScans: () => Promise<void>;
	readActivity: (input: ReadActivityInput) => Promise<LiquidActivityPage>;
	/** Gives the ordered LWK updates that build the account's wallet from empty. */
	scan: (input: ScanInput) => Promise<Uint8Array[]>;
	scanAndRead: (input: ScanInput) => Promise<LiquidWalletSnapshot>;
};
