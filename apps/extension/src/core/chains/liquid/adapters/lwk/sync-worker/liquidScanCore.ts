import { logger } from "@/core/logger";

import type {
	LiquidActivityPage,
	LiquidAssetBalance,
	LiquidWalletSnapshot,
} from "../../../application/backends/LiquidWalletBackend";
import { LIQUID_NATIVE_ASSET } from "../../../domain/LiquidAsset";
import { createLwkBlockchainClient } from "../createLwkBlockchainClient";
import { createLwkNetwork, type LwkNetwork } from "../createLwkNetwork";
import { loadLwkWasm, type LwkWasmModule } from "../loadLwkWasm";
import { readOwnedWalletUtxos, sumByAsset } from "../wallet/readOwnedWalletUtxos";
import { readWalletActivity } from "../wallet/readWalletData";
import { type AssetMetadata, resolveIssuedAssetMetadata } from "../wallet/resolveAssetMetadata";
import type { FreshScanTiming } from "./FreshScan";
import { RATE_LIMITED, TOO_SLOW } from "./scanErrors";
import { StoredWalletLogs } from "./StoredWalletLogs";
import type { ExpireScansInput, ReadActivityInput, ScanInput } from "./SyncWorkerClient";
import { WalletLog } from "./WalletLog";

export type LiquidScanInput = ScanInput & { id: number };

export type LiquidReadActivityInput = ReadActivityInput & { id: number };

// Without registry metadata the decimals are unknown, so amounts stay in raw units.
const UNKNOWN_ASSET_DECIMALS = 0;

const SCAN_TIMING: FreshScanTiming = {
	// A quote, a Max and the send itself follow each other within seconds, and each would scan again.
	freshMs: 30_000,
	// LWK backs off up to a minute on a rate-limited backend, past the popup's 60 s wait.
	limitMs: 40_000,
	staleMs: 60_000,
	tooSlow: () => new Error(TOO_SLOW),
};

// Past this many updates LWK merges the log into one update.
const WALLET_LOG_MERGE_THRESHOLD = 10;

const storedLogs = StoredWalletLogs.open();
const walletLogs = new Map<string, WalletLog>();

// A scan still waiting on the old backend must not hold back the first scan after a switch.
function walletLogKey({ chain, descriptor }: ExpireScansInput): string {
	return `${chain.id}:${chain.settings.backend.url}:${chain.settings.policyAsset ?? ""}:${descriptor}`;
}

export async function scanUpdates(input: LiquidScanInput): Promise<Uint8Array[]> {
	const { log } = await syncedLog(input);

	return log.updates;
}

/** A broadcast changes the account's coins, so its next scan reads the backend again. */
export function expireScans(input: ExpireScansInput): void {
	walletLogs.get(walletLogKey(input))?.expire();
}

/** A removed account leaves no wallet history behind, in memory or on disk. */
export async function forgetScans(): Promise<void> {
	for (const log of walletLogs.values()) log.forget();

	walletLogs.clear();
	await storedLogs?.clear();
}

export async function scanAndRead(input: LiquidScanInput): Promise<LiquidWalletSnapshot> {
	const scanStartedAt = Date.now();
	const { log, lwk, network } = await syncedLog(input);
	const utxos = readOwnedWalletUtxos(log.wollet);
	const rawPolicyAssetId = network.policyAsset().toString();
	const assets = await buildAssetBalances(lwk, network, sumByAsset(utxos), rawPolicyAssetId);

	logger.debug("[liquid-sync] scanAndRead done", {
		assetCount: assets.length,
		id: input.id,
		ms: Date.now() - scanStartedAt,
		utxoCount: utxos.length,
	});

	return { assets, utxos };
}

export function readActivity(input: LiquidReadActivityInput): LiquidActivityPage {
	const log = walletLogs.get(walletLogKey(input));

	if (!log) return { items: [], nextCursor: null };

	const all = readWalletActivity(log.wollet, input.rawAssetId);
	const offset = parseActivityCursor(input.cursor);
	const items = all.slice(offset, offset + input.limit);
	const nextOffset = offset + items.length;

	return { items, nextCursor: nextOffset < all.length ? String(nextOffset) : null };
}

async function syncedLog(input: LiquidScanInput) {
	const lwk = await loadLwkWasm();
	const network = createLwkNetwork(lwk, input.chain);
	const logKey = walletLogKey(input);
	let log = walletLogs.get(logKey);

	if (!log) {
		log = new WalletLog(
			(store) =>
				new lwk.WolletBuilder(network, new lwk.WolletDescriptor(input.descriptor))
					.withExperimentalStore(store)
					.withMergeThreshold(WALLET_LOG_MERGE_THRESHOLD)
					.build(),
			{ storage: storedLogs?.forLog(lwk, logKey, input.descriptor), timing: SCAN_TIMING },
		);
		walletLogs.set(logKey, log);
	}

	await log.sync(async (wollet) => {
		const client = createLwkBlockchainClient(lwk, input.chain, network);
		const scanStartedAt = Date.now();

		logger.debug("[liquid-sync] fullScan…", { chainId: input.chain.id, id: input.id });

		try {
			const update = await client.fullScan(wollet);

			logger.debug("[liquid-sync] fullScan done", {
				hasUpdate: Boolean(update),
				id: input.id,
				ms: Date.now() - scanStartedAt,
			});

			return update;
		} catch (error) {
			// LWK's error reaches here as text, so only the wording tells a rate limit apart.
			throw String(error).includes("rate limited") ? new Error(RATE_LIMITED) : error;
		} finally {
			client.free();
		}
	}, input);

	return { log, lwk, network };
}

function parseActivityCursor(cursor: string | null): number {
	if (cursor === null) return 0;

	const parsed = Number.parseInt(cursor, 10);

	return Number.isInteger(parsed) && parsed >= 0 ? parsed : 0;
}

async function buildAssetBalances(
	lwk: LwkWasmModule,
	network: LwkNetwork,
	balances: Map<string, bigint>,
	rawPolicyAssetId: string,
): Promise<LiquidAssetBalance[]> {
	const issuedRawAssetIds = [...balances.keys()].filter(
		(rawAssetId) => rawAssetId !== rawPolicyAssetId,
	);
	const metadata = await resolveIssuedAssetMetadata(lwk, network, issuedRawAssetIds);

	const assets = [...balances].map(([rawAssetId, sats]) =>
		toAssetBalance(rawAssetId, sats, rawPolicyAssetId, metadata.get(rawAssetId)),
	);

	if (!assets.some((asset) => asset.isNative)) {
		assets.push(toAssetBalance(rawPolicyAssetId, 0n, rawPolicyAssetId, undefined));
	}

	return assets.toSorted((a, b) => {
		if (a.isNative !== b.isNative) return a.isNative ? -1 : 1;

		const diff = BigInt(b.amountSats) - BigInt(a.amountSats);

		return diff > 0n ? 1 : diff < 0n ? -1 : 0;
	});
}

function toAssetBalance(
	rawAssetId: string,
	sats: bigint,
	rawPolicyAssetId: string,
	metadata: AssetMetadata | undefined,
): LiquidAssetBalance {
	const isNative = rawAssetId === rawPolicyAssetId;
	const label = `${rawAssetId.slice(0, 4)}…${rawAssetId.slice(-4)}`;

	if (isNative) {
		return {
			amountSats: sats.toString(),
			decimals: LIQUID_NATIVE_ASSET.decimals,
			isNative,
			metadata: { isNative, issuerDomain: null, verified: true },
			name: LIQUID_NATIVE_ASSET.name,
			rawAssetId,
			symbol: LIQUID_NATIVE_ASSET.symbol,
		};
	}

	return {
		amountSats: sats.toString(),
		decimals: metadata?.decimals ?? UNKNOWN_ASSET_DECIMALS,
		isNative,
		metadata: {
			isNative,
			issuerDomain: metadata?.issuerDomain ?? null,
			verified: metadata !== undefined,
		},
		name: metadata?.name ?? "Unknown asset",
		rawAssetId,
		symbol: metadata?.symbol ?? label,
	};
}
