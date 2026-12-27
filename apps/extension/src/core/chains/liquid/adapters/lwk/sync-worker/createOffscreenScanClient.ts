import browser from "webextension-polyfill";

import { base64ToBytes } from "@/helpers/base64";
import { sleep } from "@/helpers/promise";

import { OFFSCREEN_SCAN_TARGET, type OffscreenScanResponse } from "./offscreenProtocol";
import type {
	ExpireScansInput,
	ReadActivityInput,
	ScanInput,
	SyncWorkerClient,
} from "./SyncWorkerClient";

type ChromeOffscreenApi = {
	createDocument: (parameters: {
		justification: string;
		reasons: string[];
		url: string;
	}) => Promise<void>;
	hasDocument: () => Promise<boolean>;
};

export function getChromeOffscreen(): ChromeOffscreenApi | undefined {
	return (globalThis as { chrome?: { offscreen?: ChromeOffscreenApi } }).chrome?.offscreen;
}

const OFFSCREEN_DOCUMENT_URL = "src/offscreen.html";
const NOT_LISTENING = "Receiving end does not exist";
const LISTENER_WAIT_ATTEMPTS = 40;
const LISTENER_WAIT_MS = 50;

let creatingDocument: Promise<void> | null = null;

async function ensureOffscreenDocument(offscreen: ChromeOffscreenApi): Promise<void> {
	if (await offscreen.hasDocument()) return;

	creatingDocument ??= offscreen
		.createDocument({
			justification: "Run the Liquid wallet blockchain scan (WASM) off the service worker thread.",
			reasons: ["WORKERS"],
			url: OFFSCREEN_DOCUMENT_URL,
		})
		.finally(() => {
			creatingDocument = null;
		});

	await creatingDocument;
}

type OffscreenRequestPayload =
	| { input: ExpireScansInput; op: "expireScans" }
	| { op: "forgetScans" }
	| { input: ScanInput; op: "scan" | "scanAndRead" }
	| { input: ReadActivityInput; op: "readActivity" };

async function requestScan(payload: OffscreenRequestPayload): Promise<OffscreenScanResponse> {
	const offscreen = getChromeOffscreen();

	if (!offscreen) throw new Error("chrome.offscreen is unavailable in this context.");

	await ensureOffscreenDocument(offscreen);

	for (let attempt = 1; ; attempt += 1) {
		try {
			// oxlint-disable-next-line no-await-in-loop
			return (await browser.runtime.sendMessage({
				...payload,
				target: OFFSCREEN_SCAN_TARGET,
			})) as OffscreenScanResponse;
		} catch (error) {
			// A document just created may not be listening yet.
			if (attempt >= LISTENER_WAIT_ATTEMPTS || !String(error).includes(NOT_LISTENING)) throw error;

			// oxlint-disable-next-line no-await-in-loop
			await sleep(LISTENER_WAIT_MS);
		}
	}
}

export function createOffscreenScanClient(): SyncWorkerClient {
	return {
		async expireScans(input) {
			await request({ input, op: "expireScans" });
		},
		async forgetScans() {
			await request({ op: "forgetScans" });
		},
		async readActivity(input) {
			const { items, nextCursor } = await request({ input, op: "readActivity" });

			return { items, nextCursor };
		},
		async scan(input) {
			const { updatesBase64 } = await request({ input, op: "scan" });

			return { updates: updatesBase64.map(base64ToBytes) };
		},
		async scanAndRead(input) {
			const { assets, utxos } = await request({ input, op: "scanAndRead" });

			return { assets, utxos };
		},
	};
}

async function request<Op extends OffscreenRequestPayload["op"]>(
	payload: OffscreenRequestPayload & { op: Op },
): Promise<Extract<OffscreenScanResponse, { op: Op }>> {
	const response = await requestScan(payload);

	if (!response.ok) throw new Error(response.error);
	if (response.op !== payload.op) throw new Error("Unexpected offscreen scan response.");

	return response as Extract<OffscreenScanResponse, { op: Op }>;
}
