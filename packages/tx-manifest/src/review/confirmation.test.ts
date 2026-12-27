import { describe, expect, test } from "bun:test";

import { computed, verified } from "../confirmation/provenance";
import { toShownConfirmation } from "../index";
import type { ActionRequest } from "../request/request";
import {
	ACCOUNT,
	DERIVED,
	type Document,
	Fixture,
	POLICY_ASSET,
	PUBKEY,
	reviewed,
	TXID,
	sizedFee,
} from "./reviewForTests";

const p2pk = Fixture.load("p2pk");

const pay = (overrides: Partial<ActionRequest> = {}) =>
	p2pk.request("Pay", { params: { amount_sat: 1000, pubkey: PUBKEY }, ...overrides });

const receive = (overrides: Partial<ActionRequest> = {}) =>
	p2pk.request("Receive", {
		params: { pubkey: PUBKEY },
		state: { utxos: [{ txid: TXID, utxo_type: "p2pk_output", vout: 0 }] },
		...overrides,
	});

const received = (manifest: Document = p2pk.manifest) => reviewed(receive({ manifest }));
const shown = async (manifest?: Document) => (await received(manifest)).confirmation;

function confidentialAt(at: number, confidential: boolean | undefined): Document {
	return p2pk.editedAction("Receive", (action) => {
		const output = (action.outputs as Document[])[at]!;

		if (confidential === undefined) {
			delete output.confidential;
		} else {
			output.confidential = confidential;
		}
	}).manifest;
}

const saying = (confidential: boolean | undefined) => confidentialAt(0, confidential);

function changeSaying(confidential: boolean | undefined | "absent"): Document {
	return p2pk.editedAction("Receive", (action) => {
		const outputs = action.outputs as Document[];

		outputs[0]!.confidential = confidential === true;

		if (confidential === "absent") {
			outputs.pop();
			action.allow_change = "lbtc_only";
		} else if (confidential !== undefined) {
			outputs[1]!.confidential = confidential;
		}
	}).manifest;
}

describe("what the wallet established for itself", () => {
	test("names which account is acting, because the wallet chose it implicitly", async () => {
		expect((await shown()).account).toMatchObject({ origin: "computed", value: ACCOUNT });
	});

	test("shows what the wallet worked the fee out to be, as its own figure", async () => {
		const model = await shown();

		expect(model.feeSats.value > 0n).toBe(true);
		expect(model.feeSats.origin).toBe("computed");
	});

	test("and that figure is what the transaction it settles on costs at the rate it read", async () => {
		const result = await received();

		expect(result.confirmation.feeSats.value).toBe(result.estimatedFeeSats);
		expect(result.estimatedFeeSats).toBe(sizedFee(result, result.feeRateSatsPerKvb));
	});

	test("names the asset the network charges its fee in, canonically", async () => {
		expect((await shown()).feeAsset).toMatchObject({ origin: "computed", value: POLICY_ASSET });
	});

	test("shows the balance change per asset, as the wallet's own finding", async () => {
		const model = await shown();

		expect(model.netEffect).toHaveLength(1);
		expect(model.netEffect[0]?.asset).toMatchObject({ origin: "computed", value: POLICY_ASSET });
		expect(model.netEffect[0]?.sats.origin).toBe("computed");
	});

	test("and that change is the program's holding back, less what the fee takes", async () => {
		const result = await received();

		expect(result.confirmation.netEffect[0]?.sats.value).toBe(50_000n - result.estimatedFeeSats);
	});

	test("and reads as an outgoing figure when the action pays a program", async () => {
		const result = await reviewed(pay());

		expect(result.confirmation.netEffect[0]?.sats.value).toBe(-1000n - result.estimatedFeeSats);
	});

	test("marks a program it compared against the chain as checked", async () => {
		const [program] = (await shown()).programs;

		expect(program?.verified).toMatchObject({ origin: "computed", value: true });
		expect(program?.address).toMatchObject({ origin: "verified", value: DERIVED });
	});

	test("and says so plainly about one it did not", async () => {
		const result = await reviewed(pay());

		expect(result.confirmation.programs[0]?.verified).toMatchObject({
			origin: "computed",
			value: false,
		});
		expect(result.confirmation.programs[0]?.address.origin).toBe("computed");
	});
});

describe("what the dapp merely said", () => {
	test("the protocol's name is the dapp's", async () => {
		expect((await shown()).protocol).toMatchObject({ origin: "dapp", value: "p2pk-simplicity" });
	});

	test("the action's name is the dapp's", async () => {
		expect((await shown()).action).toMatchObject({ origin: "dapp", value: "Receive" });
	});

	test("the action's intent is the dapp's, with its references filled in", async () => {
		const manifest = p2pk.editedAction("Receive", (action) => {
			action.intent = "spend to {params.pubkey:short}";
		}).manifest;

		expect((await shown(manifest)).summary).toMatchObject({
			origin: "dapp",
			value: [{ text: `spend to ${PUBKEY}` }],
		});
	});

	test("and an asset it marks with :symbol is handed over as the asset, for the wallet to name", async () => {
		const manifest = p2pk.editedAction("Receive", (action) => {
			(action.params as Record<string, Document>).paid_in = {
				default: POLICY_ASSET,
				type: "liquid.asset_id",
			};
			action.intent = "reclaim {params.paid_in:symbol} from a key";
		}).manifest;

		expect((await shown(manifest)).summary?.value).toEqual([
			{ text: "reclaim " },
			{ asset: POLICY_ASSET },
			{ text: " from a key" },
		]);
	});

	test("and an amount next to its asset is handed over in base units, for the wallet to scale", async () => {
		const said = async (intent: string) => {
			const manifest = p2pk.editedAction("Receive", (action) => {
				Object.assign(action.params as Record<string, Document>, {
					locked: { default: "3400", type: "u64" },
					paid_in: { default: POLICY_ASSET, type: "liquid.asset_id" },
				});
				action.intent = intent;
			}).manifest;

			return (await shown(manifest)).summary?.value;
		};
		const amount = { asset: POLICY_ASSET, sats: "3400" };

		expect(await said("lock {params.locked} {params.paid_in:symbol} now")).toEqual([
			{ text: "lock " },
			amount,
			{ text: " now" },
		]);
		expect(await said("{params.locked} of {params.paid_in:symbol}")).toEqual([amount]);
		expect(await said("{params.locked} times {params.paid_in:symbol}")).toEqual([
			{ text: "3400 times " },
			{ asset: POLICY_ASSET },
		]);
	});

	test("and a reference nothing resolves stays as the dapp wrote the reference", async () => {
		const manifest = p2pk.editedAction("Receive", (action) => {
			action.intent = "spend to {params.nobody:symbol}";
		}).manifest;

		expect((await shown(manifest)).summary?.value).toEqual([
			{ text: "spend to {params.nobody:symbol}" },
		]);
	});

	test("each leg's ui label is the dapp's, in either spelling", async () => {
		const manifest = p2pk.editedAction("Receive", (action) => {
			((action.inputs as Document[])[0] ?? {}).ui = { label: "the locked output", role: "spend" };
			((action.outputs as Document[])[0] ?? {}).ui = "reclaimed funds";
		}).manifest;
		const model = await shown(manifest);

		expect(model.inputs.find((row) => row.kind === "program")?.label).toMatchObject({
			origin: "dapp",
			value: "the locked output",
		});
		expect(model.outputs.find((row) => row.kind === "wallet")?.label).toMatchObject({
			origin: "dapp",
			value: "reclaimed funds",
		});
	});

	test("and a leg without one carries no label, whatever its description says", async () => {
		const model = await shown();

		expect([...model.inputs, ...model.outputs].every((row) => row.label === undefined)).toBe(true);
	});

	test("and there is no summary where the action states no intent", async () => {
		expect((await shown()).summary).toBeUndefined();
	});

	test("and so is its word for what kind of output a program is", async () => {
		expect((await shown()).programs[0]?.utxoType).toMatchObject({
			origin: "dapp",
			value: "p2pk_output",
		});
	});
});

describe("what a person is told about a blinded amount", () => {
	async function blinded(manifest: Document) {
		return (await shown(manifest)).blindedAmounts.map((row) => ({
			decidedBy: row.decidedBy.value,
			id: row.id.value,
		}));
	}

	test("when the protocol asked for it outright", async () => {
		expect(await blinded(saying(true))).toContainEqual({
			decidedBy: "this protocol asks for it to be blinded",
			id: "received_out",
		});
	});

	test("when nobody said anything and this network's own answer is to blind", async () => {
		expect(await blinded(saying(undefined))).toContainEqual({
			decidedBy: "nothing says otherwise and this network blinds an output by default",
			id: "received_out",
		});
	});

	test("and says nothing about an output the protocol leaves in the open", async () => {
		expect((await blinded(saying(false))).map((row) => row.id)).not.toContain("received_out");
	});

	test("the sentence is the wallet's and the name beside it is the dapp's", async () => {
		const [row] = (await shown(saying(true))).blindedAmounts;

		expect(row?.decidedBy.origin).toBe("computed");
		expect(row?.id.origin).toBe("dapp");
	});
});

describe("what a person is told about an amount this wallet published", () => {
	async function published(manifest: Document) {
		return (await shown(manifest)).publishedAmounts.map((row) => ({
			id: row.id.value,
			reason: row.reason.value,
		}));
	}

	test("for change nothing sets the blinding of, which is what the whole corpus does", async () => {
		expect(await published(changeSaying(undefined))).toEqual([
			{
				id: "fee_change",
				reason:
					"the protocol does not ask for the change to be blinded, so the amount stays explicit for the next action to spend",
			},
		]);
	});

	test("and for change the document declares none of and lets the wallet add", async () => {
		expect(await published(changeSaying("absent"))).toEqual([
			{
				id: "change",
				reason:
					"the protocol does not ask for the change to be blinded, so the amount stays explicit for the next action to spend",
			},
		]);
	});

	test("but for no change the protocol asked to be blinded, which counts among the blinded amounts", async () => {
		const model = await shown(changeSaying(true));

		expect(model.publishedAmounts).toEqual([]);
		expect(model.blindedAmounts.map((row) => [row.id.value, row.decidedBy.value])).toContainEqual([
			"fee_change",
			"this protocol asks for it to be blinded",
		]);
	});

	test("and no longer counts that change among the amounts it blinds", async () => {
		const model = await shown(changeSaying(undefined));

		expect(model.blindedAmounts.map((row) => row.id.value)).not.toContain("fee_change");
	});

	test("unless the change is all that keeps a single blinded output from being worked out", async () => {
		const model = await shown(confidentialAt(1, undefined));

		expect(model.publishedAmounts).toEqual([]);
		expect(model.blindedAmounts.map((row) => [row.id.value, row.decidedBy.value])).toContainEqual([
			"fee_change",
			"every input amount is public, so one blinded output alone could be worked out from the other amounts; blinding the change as well keeps the outputs hidden",
		]);
	});
});

describe("what the transaction spends and creates", () => {
	test("lists a program it spends by its type, at the address the chain confirmed", async () => {
		expect((await shown()).inputs[0]).toEqual({
			address: verified(DERIVED),
			asset: computed(POLICY_ASSET),
			kind: "program",
			name: verified("p2pk_output"),
			sats: computed(50_000n),
		});
	});

	test("and the wallet's own coins by the asset each one funds", async () => {
		const { inputs } = (await reviewed(pay())).confirmation;

		expect(inputs.length).toBeGreaterThan(0);
		expect(inputs.every((row) => row.kind === "wallet")).toBe(true);
		expect(inputs[0]?.asset).toEqual(computed(POLICY_ASSET));
	});

	test("names a program it pays by its type, at the address the wallet derived", async () => {
		const { outputs } = (await reviewed(pay())).confirmation;

		expect(outputs.find((row) => row.kind === "program")).toMatchObject({
			address: computed(DERIVED),
			name: computed("p2pk_output"),
			sats: computed(1000n),
		});
	});

	test("and tells change apart from what the action pays", async () => {
		const { outputs } = (await reviewed(pay())).confirmation;

		expect(outputs.map((row) => row.kind)).toContain("change");
	});
});

describe("the model as it crosses to a surface", () => {
	test("writes every amount as a decimal string", async () => {
		const result = await received();
		const crossed = toShownConfirmation(result.confirmation);

		expect(crossed.feeSats.value).toBe(result.estimatedFeeSats.toString());
		expect(crossed.netEffect[0]?.sats.value).toBe(
			result.confirmation.netEffect[0]?.sats.value.toString(),
		);
		expect(crossed.inputs[0]?.sats.value).toBe("50000");
	});

	test("and survives the encoding the bus actually uses", async () => {
		const crossed = toShownConfirmation((await received()).confirmation);

		expect(JSON.parse(JSON.stringify(crossed)).account.value).toBe(ACCOUNT);
	});

	test("keeping each value's origin, which is the whole reason it is carried", async () => {
		const crossed = toShownConfirmation((await received()).confirmation);

		expect(crossed.feeSats.origin).toBe("computed");
		expect(crossed.netEffect[0]?.sats.origin).toBe("computed");
		expect(crossed.protocol.origin).toBe("dapp");
	});
});

describe("what the confirmation says a contract is", () => {
	test("carries the contract's own hashes beside the address its funds sit at", async () => {
		const result = await received();

		expect(result.confirmation.programs).not.toHaveLength(0);

		for (const row of result.confirmation.programs) {
			expect(row.cmr.value).toHaveLength(64);
			expect(row.tapleafHash.value).toHaveLength(64);
			expect(row.cmr.value).not.toBe(row.tapleafHash.value);
			expect(row.cmr.value).not.toBe(row.address.value);
		}
	});

	test("and says both were worked out here rather than taken from the dapp", async () => {
		const result = await received();

		for (const row of result.confirmation.programs) {
			expect(row.cmr.origin).toBe("computed");
			expect(row.tapleafHash.origin).toBe("computed");
		}
	});
});
