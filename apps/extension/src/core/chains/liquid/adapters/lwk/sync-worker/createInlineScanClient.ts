import { expireScans, forgetScans, readActivity, scan, scanAndRead } from "./liquidScanCore";
import type { SyncWorkerClient } from "./SyncWorkerClient";

export function createInlineScanClient(): SyncWorkerClient {
	return {
		expireScans: async (input) => expireScans(input),
		forgetScans,
		readActivity: async (input) => readActivity(input),
		scan,
		scanAndRead,
	};
}
