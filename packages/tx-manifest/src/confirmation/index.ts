import { isHash } from "../chain/hex";
import { integerOf } from "../chain/integers";
import type { Action, Manifest } from "../document/manifest";
import type { Ui } from "../document/schema";
import { Refusal } from "../refusal";
import type { ManifestReview } from "../review";
import type { PlannedInput, ReviewedOutput } from "../review/types";
import { describeBlinding } from "../transaction/blinding";
import type { PlannedIssuance } from "../transaction/issuance";
import type { Scope } from "../values/scope";
import { computed, fromDapp, map, type Origin, type Provenanced, verified } from "./provenance";

export type NetEffect = {
	asset: Provenanced<string>;
	sats: Provenanced<bigint>;
};

export type BlindedAmount = {
	decidedBy: Provenanced<string>;
	id: Provenanced<string>;
};

export type FlowRow = {
	address?: Provenanced<string>;
	asset: Provenanced<string>;
	dataBytes?: number;
	kind: ReviewedOutput["pays"];
	label?: Provenanced<string>;
	name?: Provenanced<string>;
	/** The x-only key a taproot output pays, exactly as the dapp wrote the key. */
	outputKey?: Provenanced<string>;
	sats: Provenanced<bigint>;
};

export type PublishedAmount = {
	id: Provenanced<string>;
	reason: Provenanced<string>;
};

export type ProgramRow = {
	address: Provenanced<string>;
	cmr: Provenanced<string>;
	tapleafHash: Provenanced<string>;
	utxoType: Provenanced<string>;
	verified: Provenanced<boolean>;
};

export type IssuanceRow = {
	asset: Provenanced<string>;
	/** The issuing input's position in the transaction. */
	index: number;
	kind: PlannedIssuance["kind"];
	sats: Provenanced<bigint>;
	token: Provenanced<string>;
	tokenSats: Provenanced<bigint>;
};

/** An amount written next to its asset travels with that asset, so the wallet can show its units. */
export type IntentPart = { text: string } | { asset: string; sats?: string };

export type ConfirmationModel = {
	account: Provenanced<string>;
	action: Provenanced<string>;
	issuances: IssuanceRow[];
	programs: ProgramRow[];
	feeAsset: Provenanced<string>;
	feeSats: Provenanced<bigint>;
	blindedAmounts: BlindedAmount[];
	inputs: FlowRow[];
	netEffect: NetEffect[];
	outputs: FlowRow[];
	protocol: Provenanced<string>;
	publishedAmounts: PublishedAmount[];
	summary?: Provenanced<IntentPart[]>;
};

export type ReviewedPlan = Omit<ManifestReview, "confirmation">;

export function confirmationModel(
	review: ReviewedPlan,
	manifest: Manifest,
	action: Action,
	input: { accountLabel: string; policyAsset: string; scope: Scope },
): ConfirmationModel {
	const summary = intentOf(action, input.scope);
	const labels = {
		inputs: labelsOf(action.inputs),
		outputs: labelsOf(action.outputs),
	};

	return {
		account: computed(input.accountLabel),
		action: fromDapp(review.action),
		issuances: review.issuances.map((issuance) => issuanceRow(review, issuance)),
		programs: review.programs.map((found) => ({
			address:
				found.verified === "matches-chain" ? verified(found.address) : computed(found.address),
			cmr: computed(found.cmr),
			tapleafHash: computed(found.tapleafHash),
			utxoType: fromDapp(found.utxoType),
			verified: computed(found.verified === "matches-chain"),
		})),
		feeAsset: computed(input.policyAsset),
		feeSats: computed(review.estimatedFeeSats),
		blindedAmounts: blindedAmounts(review),
		inputs: review.inputOrder.map((planned) =>
			labelled(
				inputRow(review, planned),
				planned.source === "program" ? planned.program.id : undefined,
				labels.inputs,
			),
		),
		netEffect: review.movements.map((movement) => ({
			asset: computed(movement.asset),
			sats: computed(movement.sats),
		})),
		outputs: review.outputs.map((output) =>
			labelled(outputRow(review, output), output.id, labels.outputs),
		),
		protocol: fromDapp(manifest.protocol ?? ""),
		publishedAmounts: publishedAmounts(review),
		...(summary === undefined ? {} : { summary: fromDapp(summary) }),
	};
}

function labelsOf(legs: { label: string; ui?: Ui }[]): Map<string, string> {
	return new Map(
		legs.flatMap(({ label, ui }) => {
			const written = typeof ui === "string" ? ui : ui?.label;

			return written === undefined ? [] : [[label, written] as const];
		}),
	);
}

function labelled(row: FlowRow, id: string | undefined, labels: Map<string, string>): FlowRow {
	const label = id === undefined ? undefined : labels.get(id);

	return label === undefined ? row : { ...row, label: fromDapp(label) };
}

function issuanceRow(review: ReviewedPlan, issuance: PlannedIssuance): IssuanceRow {
	const { txid, vout } = issuance.outpoint;

	return {
		asset: computed(issuance.asset),
		index: review.inputOrder.findIndex((planned) => {
			const spent = planned.source === "wallet" ? planned.utxo : planned.program;

			return spent.txid === txid && spent.vout === vout;
		}),
		kind: issuance.kind,
		sats: computed(issuance.assetAmountSats),
		token: computed(issuance.reissuanceToken),
		tokenSats: computed(issuance.inflationAmountSats),
	};
}

function inputRow(review: ReviewedPlan, planned: PlannedInput): FlowRow {
	if (planned.source === "wallet") {
		return {
			asset: computed(planned.asset),
			kind: "wallet",
			sats: computed(BigInt(planned.utxo.amount)),
		};
	}

	const { asset, id, sats, utxoType } = planned.program;
	const found = review.programs.find((program) => program.role === "spent" && program.id === id);

	return {
		...(found === undefined ? {} : { address: verified(found.address) }),
		asset: computed(asset),
		kind: "program",
		name: verified(utxoType),
		sats: computed(sats),
	};
}

function outputRow(review: ReviewedPlan, output: ReviewedOutput): FlowRow {
	const amount = { asset: computed(output.asset), kind: output.pays, sats: computed(output.sats) };

	switch (output.pays) {
		case "address": {
			return {
				...amount,
				address: fromDapp(output.address ?? ""),
				name: fromDapp(output.id),
			};
		}

		case "data": {
			return {
				...amount,
				dataBytes: Math.max(0, output.scriptPubKeyHex.length / 2 - 2),
				name: fromDapp(output.id),
			};
		}

		case "taproot": {
			return { ...amount, outputKey: fromDapp(output.scriptPubKeyHex.slice(4)) };
		}

		case "program": {
			const found = review.programs.find(
				(program) => program.role === "created" && program.id === output.id,
			);

			return found === undefined
				? { ...amount, name: fromDapp(output.id) }
				: {
						...amount,
						address:
							found.verified === "matches-chain"
								? verified(found.address)
								: computed(found.address),
						name: computed(found.utxoType),
					};
		}

		default: {
			return amount;
		}
	}
}

function blindedAmounts(review: ReviewedPlan): BlindedAmount[] {
	return review.outputs
		.filter((output) => output.blinded)
		.map((output) => ({
			decidedBy: computed(describeBlinding(output.decidedBy)),
			id: fromDapp(output.id),
		}));
}

function publishedAmounts(review: ReviewedPlan): PublishedAmount[] {
	return review.outputs
		.filter(
			(output) => output.decidedBy === "spendable-change" || output.decidedBy === "lone-output",
		)
		.map((output) => ({
			id: fromDapp(output.id),
			reason: computed(describeBlinding(output.decidedBy)),
		}));
}

export function describeOrigin(origin: Origin): string {
	switch (origin) {
		case "computed": {
			return "worked out by this wallet";
		}

		case "dapp": {
			return "claimed by the dapp";
		}

		default: {
			return "checked by this wallet against the network";
		}
	}
}

const INTENT_REFERENCE = /\{(?<ref>[^{}:]+)(?::(?<format>[^{}]*))?\}/g;
const BEFORE_ITS_ASSET = /^ (?:of )?$/;

function intentOf(action: Action, scope: Scope): IntentPart[] | undefined {
	if (action.intent === undefined) {
		return undefined;
	}

	const parts: IntentPart[] = [];
	let text = "";
	let amount: string | undefined;
	let at = 0;

	const endText = () => {
		if (text !== "") parts.push({ text });
		text = "";
	};

	for (const match of action.intent.matchAll(INTENT_REFERENCE)) {
		const between = action.intent.slice(at, match.index);
		const found = Refusal.attempt(() =>
			scope.reference((match.groups?.ref ?? "").trim(), "expression"),
		);

		at = match.index + match[0].length;

		if (match.groups?.format === "symbol" && typeof found === "string" && isHash(found)) {
			const sats = BEFORE_ITS_ASSET.test(between) ? amount : undefined;

			text = sats === undefined ? text + between : text.slice(0, -sats.length);
			endText();
			parts.push({ asset: found.toLowerCase(), ...(sats === undefined ? {} : { sats }) });
			amount = undefined;
		} else {
			const shown = found === undefined ? match[0] : String(found);

			text += between + shown;
			amount = integerOf(found) === undefined || !/^\d+$/.test(shown) ? undefined : shown;
		}
	}

	text += action.intent.slice(at);
	endText();

	return parts;
}

type ShownAmount = { asset: Provenanced<string>; sats: Provenanced<string> };

export type ShownIssuanceRow = Omit<IssuanceRow, "sats" | "tokenSats"> & {
	sats: Provenanced<string>;
	tokenSats: Provenanced<string>;
};

export type ShownFlowRow = Omit<FlowRow, "sats"> & { sats: Provenanced<string> };

export type ShownConfirmation = Omit<
	ConfirmationModel,
	"feeSats" | "inputs" | "issuances" | "netEffect" | "outputs"
> & {
	feeSats: Provenanced<string>;
	inputs: ShownFlowRow[];
	issuances: ShownIssuanceRow[];
	netEffect: ShownAmount[];
	outputs: ShownFlowRow[];
};

export function toShownConfirmation(model: ConfirmationModel): ShownConfirmation {
	return {
		...model,
		feeSats: map(model.feeSats, (sats) => sats.toString()),
		issuances: model.issuances.map((issuance) => ({
			...issuance,
			sats: map(issuance.sats, (sats) => sats.toString()),
			tokenSats: map(issuance.tokenSats, (sats) => sats.toString()),
		})),
		netEffect: model.netEffect.map((effect) => ({
			asset: effect.asset,
			sats: map(effect.sats, (sats) => sats.toString()),
		})),
		inputs: model.inputs.map(shownRow),
		outputs: model.outputs.map(shownRow),
	};
}

function shownRow(row: FlowRow): ShownFlowRow {
	return { ...row, sats: map(row.sats, (sats) => sats.toString()) };
}
