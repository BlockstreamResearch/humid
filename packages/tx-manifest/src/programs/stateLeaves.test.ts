import { expect, test } from "bun:test";

import { encodeStateLeaves } from "./stateLeaves";

const encoded = (value: unknown) =>
	encodeStateLeaves(
		[
			{
				payload: [
					{ align: "right", endian: "be", pad_to: 32, type: "u64", value: "instance.DEBT" },
				],
				type: "tapdata",
			},
		],
		{ at: "a contract", scope: { instance: { DEBT: value }, params: {} } },
	);

test("a state value sent as a JSON number is encoded like its digits", () => {
	expect(encoded(1000)).toEqual(encoded("1000"));
	expect(encoded(1000).ok).toBe(true);
});
