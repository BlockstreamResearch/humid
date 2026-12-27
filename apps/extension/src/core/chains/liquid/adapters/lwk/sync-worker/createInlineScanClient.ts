import {
	expireScans,
	forgetScans,
	readActivity as runReadActivity,
	scanAndRead as runScanAndRead,
	scanUpdates as runScanUpdates,
} from "./liquidScanCore";
import type { SyncWorkerClient } from "./SyncWorkerClient";

export function createInlineScanClient(): SyncWorkerClient {
	let seq = 0;

	return {
		async expireScans(input) {
			expireScans(input);
		},
		forgetScans,
		async readActivity(input) {
			return runReadActivity({ ...input, id: (seq += 1) });
		},
		async scan(input) {
			return { updates: await runScanUpdates({ ...input, id: (seq += 1) }) };
		},
		async scanAndRead(input) {
			return runScanAndRead({ ...input, id: (seq += 1) });
		},
	};
}
