import { describe, expect, test } from "bun:test";

import { actionOf, refusalOf } from "../review/reviewForTests";
import { Scope } from "../values/scope";
import { resolveBlindingFactors } from "./blindingFactors";

const ONE = `01${"00".repeat(31)}`;

const factors = (blinding: unknown, params: Record<string, unknown> = {}) =>
	resolveBlindingFactors(
		actionOf("Spend", { inputs: [{ blinding, utxo_source: "wallet" }] }).inputs[0]!.blinding!,
		new Scope({ params }),
	);

describe("the blinding factors a manifest states", () => {
	test("are scalars, written in the byte order the signer reads", () => {
		expect(factors({ asset_bf: "1", value_bf: 1 })).toEqual({
			assetBlindingFactor: ONE,
			valueBlindingFactor: ONE,
		});
	});

	test("read hex as a big-endian scalar", () => {
		expect(factors({ asset_bf: "0x0102" }).assetBlindingFactor).toBe(`0201${"00".repeat(30)}`);
	});

	test("work out an expression, so a covenant can advance the factor it spends", () => {
		const factor = `0x${"b1".repeat(32)}`;

		expect(factors({ value_bf: "params.FACTOR + 1" }, { FACTOR: factor }).valueBlindingFactor).toBe(
			`b2${"b1".repeat(31)}`,
		);
	});

	test("read a referenced 32-byte factor like the equal literal", () => {
		const hex = `0x${"b1".repeat(32)}`;
		const decimal = (2n ** 255n + 7n).toString();

		expect(factors({ asset_bf: "params.ABF" }, { ABF: hex })).toEqual(factors({ asset_bf: hex }));
		expect(factors({ value_bf: "params.VBF" }, { VBF: decimal })).toEqual(
			factors({ value_bf: decimal }),
		);
	});

	test("refuse a referenced factor equal to the curve order", () => {
		const order = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;

		expect(
			refusalOf(() => factors({ asset_bf: "params.ABF" }, { ABF: order.toString() })).reject,
		).toBe("document-fault");
	});

	test("leave a factor the manifest does not state to the signer", () => {
		expect(factors({ asset_bf: "1" })).toEqual({ assetBlindingFactor: ONE });
	});

	test("refuse a factor that does not fit in 32 bytes", () => {
		expect(refusalOf(() => factors({ asset_bf: `0x1${"00".repeat(32)}` })).reject).toBe(
			"document-fault",
		);
	});

	test("refuse something that is not a set of factors", () => {
		expect(refusalOf(() => factors("1")).reject).toBe("document-fault");
	});
});
