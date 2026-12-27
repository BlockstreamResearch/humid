import type {
	LiquidActivityEntry,
	LiquidAssetBalance,
	LiquidUtxoSnapshot,
} from "../../../application/backends/LiquidWalletBackend";
import type { ExpireScansInput, ReadActivityInput, ScanInput } from "./SyncWorkerClient";

export const OFFSCREEN_SCAN_TARGET = "liquid-offscreen-scan";

export type OffscreenScanMessage =
	| { op: "forgetScans"; target: typeof OFFSCREEN_SCAN_TARGET }
	| {
			input: ExpireScansInput;
			op: "expireScans";
			target: typeof OFFSCREEN_SCAN_TARGET;
	  }
	| {
			input: ScanInput;
			op: "scan" | "scanAndRead";
			target: typeof OFFSCREEN_SCAN_TARGET;
	  }
	| {
			input: ReadActivityInput;
			op: "readActivity";
			target: typeof OFFSCREEN_SCAN_TARGET;
	  };

export type OffscreenScanResponse =
	| {
			assets: LiquidAssetBalance[];
			ok: true;
			op: "scanAndRead";
			utxos: LiquidUtxoSnapshot[];
	  }
	| { error: string; ok: false }
	| {
			items: LiquidActivityEntry[];
			nextCursor: string | null;
			ok: true;
			op: "readActivity";
	  }
	| { ok: true; op: "expireScans" }
	| { ok: true; op: "forgetScans" }
	| { ok: true; op: "scan"; updatesBase64: string[] };

export function isOffscreenScanMessage(value: unknown): value is OffscreenScanMessage {
	return (
		typeof value === "object" &&
		value !== null &&
		(value as { target?: unknown }).target === OFFSCREEN_SCAN_TARGET
	);
}
