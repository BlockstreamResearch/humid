import { reverseHex } from "../chain/hex";
import type { Blinding } from "../document/schema";
import { Refusal } from "../refusal";
import { Expression } from "../values/expression";
import type { Scope } from "../values/scope";

export type BlindingFactors = {
	assetBlindingFactor?: string;
	valueBlindingFactor?: string;
};

// Blinding factors are secp256k1 tweaks, so each is below the curve order.
const CURVE_ORDER = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;

export function resolveBlindingFactors(declared: Blinding, scope: Scope): BlindingFactors {
	return {
		...(declared.asset_bf === undefined
			? {}
			: { assetBlindingFactor: factorOf(declared.asset_bf, "asset_bf", scope) }),
		...(declared.value_bf === undefined
			? {}
			: { valueBlindingFactor: factorOf(declared.value_bf, "value_bf", scope) }),
	};
}

function factorOf(declared: string | number, name: string, scope: Scope): string {
	const scalar = Refusal.amend(
		() => scalarOf(declared, scope),
		(reason) => `its ${name} ${reason}`,
	);

	return reverseHex(scalar.toString(16).padStart(64, "0"));
}

function scalarOf(declared: string | number, scope: Scope): bigint {
	const text = String(declared).trim();
	const scalar = scope.integer(declared, "expression", Expression.SCALAR);

	if (scalar < 0n || scalar >= CURVE_ORDER) {
		throw new Refusal(`is ${text}, which is not between 0 and the secp256k1 curve order.`);
	}

	return scalar;
}
