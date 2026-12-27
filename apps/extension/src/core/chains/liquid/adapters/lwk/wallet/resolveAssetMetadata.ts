import { logger } from "@/core/logger";

import type { LwkNetwork } from "../createLwkNetwork";
import type { LwkWasmModule } from "../loadLwkWasm";
import { type AssetMetadata, verifyRegistryEntry } from "./verifyRegistryEntry";

export type { AssetMetadata } from "./verifyRegistryEntry";

const REGISTRY_TIMEOUT_MS = 10_000;
const REGISTRY_CONCURRENCY = 4;
// A missing or unverifiable entry is kept for the session; only a failed request is tried again.
const FAILED_LOOKUP_RETRY_MS = 5 * 60_000;

type Lookup = { metadata: AssetMetadata | undefined; retryAt: number };

const lookups = new Map<string, Lookup>();

export async function resolveIssuedAssetMetadata(
	lwk: LwkWasmModule,
	network: LwkNetwork,
	issuedRawAssetIds: readonly string[],
): Promise<Map<string, AssetMetadata>> {
	const registryUrl = registryUrlOf(network);
	const resolved = new Map<string, AssetMetadata>();

	if (registryUrl === undefined) return resolved;

	// One limit for all lookups, because the balance waits for them.
	const signal = AbortSignal.timeout(REGISTRY_TIMEOUT_MS);
	const queue = [...issuedRawAssetIds];
	const worker = async () => {
		for (let rawAssetId = queue.shift(); rawAssetId; rawAssetId = queue.shift()) {
			// oxlint-disable-next-line no-await-in-loop -- each worker looks up its share in turn
			const metadata = await lookup(lwk, registryUrl, rawAssetId, signal);

			if (metadata) resolved.set(rawAssetId, metadata);
		}
	};

	await Promise.all(Array.from({ length: REGISTRY_CONCURRENCY }, worker));

	return resolved;
}

async function lookup(
	lwk: LwkWasmModule,
	registryUrl: string,
	rawAssetId: string,
	signal: AbortSignal,
): Promise<AssetMetadata | undefined> {
	const cached = lookups.get(rawAssetId);

	if (cached && Date.now() < cached.retryAt) return cached.metadata;

	let fetched: Lookup;

	try {
		fetched = {
			metadata: await fetchVerified(lwk, registryUrl, rawAssetId, signal),
			retryAt: Infinity,
		};
	} catch (error) {
		logger.warn("[liquid-sync] asset registry lookup failed", { error, rawAssetId });
		fetched = { metadata: undefined, retryAt: Date.now() + FAILED_LOOKUP_RETRY_MS };
	}

	lookups.set(rawAssetId, fetched);

	return fetched.metadata;
}

async function fetchVerified(
	lwk: LwkWasmModule,
	registryUrl: string,
	rawAssetId: string,
	signal: AbortSignal,
): Promise<AssetMetadata | undefined> {
	const response = await fetch(`${registryUrl}/${rawAssetId}`, { signal });

	if (response.status === 404) return undefined;
	if (!response.ok) throw new Error(`The asset registry answered ${response.status}`);

	const metadata = verifyRegistryEntry(lwk, rawAssetId, await response.json());

	if (metadata === undefined) {
		logger.warn("[liquid-sync] registry entry does not commit to its asset", { rawAssetId });
	}

	return metadata;
}

function registryUrlOf(network: LwkNetwork): string | undefined {
	if (network.isMainnet()) return "https://assets.blockstream.info";
	if (network.isTestnet()) return "https://assets-testnet.blockstream.info";

	return undefined;
}
