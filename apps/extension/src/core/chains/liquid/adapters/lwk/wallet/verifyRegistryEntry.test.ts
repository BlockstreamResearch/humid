import { expect, test } from "bun:test";

import { lwk } from "../lwkWasmForTests";
import { verifyRegistryEntry } from "./verifyRegistryEntry";

const USDT = "ce091c998b83c78bb71a632313ba3760f1763d9cfcffae02258ffa9865a37bd2";

const usdtEntry = () => ({
	asset_id: USDT,
	contract: {
		entity: { domain: "tether.to" },
		issuer_pubkey: "0337cceec0beea0232ebe14cba0197a9fbd45fcf2ec946749de920e71434c2b904",
		name: "Tether USD",
		precision: 8,
		ticker: "USDt",
		version: 0,
	},
	issuance_prevout: {
		txid: "9596d259270ef5bac0020435e6d859aea633409483ba64e232b8ba04ce288668",
		vout: 0,
	},
});

test("a contract and prevout that commit to the asset ID give its metadata", () => {
	expect(verifyRegistryEntry(lwk, USDT, usdtEntry())).toEqual({
		decimals: 8,
		issuerDomain: "tether.to",
		name: "Tether USD",
		symbol: "USDt",
	});
});

test("a version 2 contract gives its metadata", () => {
	const entry = {
		contract: {
			entity: { domain: "stable.tetherswap.io" },
			initial_issuer_pubkey: "03a8cf1c5357f0e9f11c764ef55368b1851d9a6659d9bad5f85b3078d950ae170b",
			name: "PEGx USD",
			precision: 8,
			ticker: "PEGx-USD",
			version: 2,
		},
		issuance_prevout: {
			txid: "ec8fe74b8b578be7192038b62e0533826006004fb247c356006abde213ed0f29",
			vout: 1,
		},
	};

	expect(
		verifyRegistryEntry(
			lwk,
			"491b30969d8a9a7f5eb2f5047e9d06952b0fa82a4f4ecf50c68e90304c4a9c73",
			entry,
		)?.symbol,
	).toBe("PEGx-USD");
});

test("an entry that does not commit to the asset ID gives nothing", () => {
	const renamed = usdtEntry();
	renamed.contract.name = "Tether USD Official";

	const moved = usdtEntry();
	moved.issuance_prevout.vout = 1;

	expect(verifyRegistryEntry(lwk, USDT, renamed)).toBeUndefined();
	expect(verifyRegistryEntry(lwk, USDT, moved)).toBeUndefined();
	expect(verifyRegistryEntry(lwk, "00".repeat(32), usdtEntry())).toBeUndefined();
});

test("a malformed entry gives nothing", () => {
	const wrongPrecision = usdtEntry();
	wrongPrecision.contract.precision = 9;

	expect(verifyRegistryEntry(lwk, USDT, wrongPrecision)).toBeUndefined();
	expect(verifyRegistryEntry(lwk, USDT, { contract: {} })).toBeUndefined();
	expect(verifyRegistryEntry(lwk, USDT, null)).toBeUndefined();
});
