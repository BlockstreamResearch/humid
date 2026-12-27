import { describe, expect, test } from "bun:test";

import { smplx } from "../../smplx/smplxWasmForTests";
import { lwk } from "../lwkWasmForTests";
import { addressReader } from "./readAddress";

const WALLET = new smplx.Wallet(
	"abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about",
	"liquidtestnet",
);
const readAddress = addressReader(lwk, lwk.Network.testnet());

describe("reading an address an output pays", () => {
	test("gives a confidential address's script and the blinding key the address carries", () => {
		expect(readAddress(WALLET.confidentialAddress())).toEqual({
			blindingPublicKeyHex: WALLET.blindingPublicKey(),
			scriptPubKeyHex: WALLET.scriptPubKeyHex(),
		});
	});

	test("gives an explicit address's script and no key", () => {
		expect(readAddress(WALLET.address())).toEqual({ scriptPubKeyHex: WALLET.scriptPubKeyHex() });
	});

	test("refuses an address of another network", () => {
		const mainnet = new smplx.Wallet(
			"abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about",
			"liquid",
		);

		expect(() => readAddress(mainnet.confidentialAddress())).toThrow();
	});
});
