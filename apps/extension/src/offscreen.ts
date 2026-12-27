import browser from "webextension-polyfill";

import { createInlineScanClient } from "@/core/chains/liquid/adapters/lwk/sync-worker/createInlineScanClient";
import {
	isOffscreenScanMessage,
	type OffscreenScanResponse,
} from "@/core/chains/liquid/adapters/lwk/sync-worker/offscreenProtocol";
import { bytesToBase64 } from "@/helpers/base64";

const scans = createInlineScanClient();

browser.runtime.onMessage.addListener((message) => {
	if (!isOffscreenScanMessage(message)) return undefined;

	return (async (): Promise<OffscreenScanResponse> => {
		try {
			switch (message.op) {
				case "expireScans":
					await scans.expireScans(message.input);

					return { ok: true, op: "expireScans" };
				case "forgetScans":
					await scans.forgetScans();

					return { ok: true, op: "forgetScans" };
				case "readActivity":
					return { ...(await scans.readActivity(message.input)), ok: true, op: "readActivity" };
				case "scan": {
					const updates = await scans.scan(message.input);

					return { ok: true, op: "scan", updatesBase64: updates.map(bytesToBase64) };
				}
				case "scanAndRead":
					return { ...(await scans.scanAndRead(message.input)), ok: true, op: "scanAndRead" };
			}
		} catch (error) {
			return { error: error instanceof Error ? error.message : String(error), ok: false };
		}
	})();
});
