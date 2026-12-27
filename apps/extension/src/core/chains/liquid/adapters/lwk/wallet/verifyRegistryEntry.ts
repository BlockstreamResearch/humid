import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { z } from "zod";

import type { LwkWasmModule } from "../loadLwkWasm";

export type AssetMetadata = {
	decimals: number;
	issuerDomain: string | null;
	name: string;
	symbol: string;
};

const registryEntrySchema = z.object({
	contract: z
		.object({
			entity: z.object({ domain: z.string().regex(/^[a-z0-9.-]{1,253}\.[a-z]{2,}$/iu) }),
			name: z.string().regex(/^[\x20-\x7e]{1,255}$/u),
			precision: z.number().int().min(0).max(8),
			ticker: z.string().regex(/^[a-zA-Z0-9.-]{3,24}$/u),
			version: z.literal([0, 2]),
		})
		.passthrough(),
	issuance_prevout: z.object({
		txid: z.string().regex(/^[0-9a-f]{64}$/u),
		vout: z.number().int().min(0),
	}),
});

export function verifyRegistryEntry(
	lwk: LwkWasmModule,
	rawAssetId: string,
	entry: unknown,
): AssetMetadata | undefined {
	const parsed = registryEntrySchema.safeParse(entry);

	if (!parsed.success) return undefined;

	const { contract, issuance_prevout: prevout } = parsed.data;
	const contractHash = lwk.ContractHash.fromBytes(sha256(utf8ToBytes(canonicalJson(contract))));
	const outPoint = new lwk.OutPoint(`${prevout.txid}:${prevout.vout}`);
	const assetId = lwk.assetIdFromIssuance(outPoint, contractHash);

	try {
		if (assetId.toString() !== rawAssetId) return undefined;
	} finally {
		assetId.free();
		outPoint.free();
		contractHash.free();
	}

	return {
		decimals: contract.precision,
		issuerDomain: contract.entity.domain,
		name: contract.name,
		symbol: contract.ticker,
	};
}

function canonicalJson(value: unknown): string {
	if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;

	if (value !== null && typeof value === "object") {
		const entries = Object.entries(value).toSorted(([left], [right]) =>
			left < right ? -1 : left > right ? 1 : 0,
		);

		return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(",")}}`;
	}

	return JSON.stringify(value);
}
