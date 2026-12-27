import { createInlineScanClient } from "./createInlineScanClient";
import { createOffscreenScanClient, getChromeOffscreen } from "./createOffscreenScanClient";
import type { SyncWorkerClient } from "./SyncWorkerClient";

let sharedClient: SyncWorkerClient | null = null;

/** The service worker sends scans to the offscreen document; every other context runs them inline. */
export function getSyncWorkerClient(): SyncWorkerClient {
	sharedClient ??=
		typeof window === "undefined" && getChromeOffscreen()
			? createOffscreenScanClient()
			: createInlineScanClient();

	return sharedClient;
}
