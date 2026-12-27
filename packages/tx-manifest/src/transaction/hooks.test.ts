import { describe, expect, test } from "bun:test";

import { Scope } from "../values/scope";
import { runHook } from "./hooks";

const FACTOR = `0x${"b1".repeat(32)}`;
const SCOPE = new Scope({ instance: { F: FACTOR }, params: {} });

describe("a hook", () => {
	test("advances a 32-byte factor", () => {
		const set = runHook({ "instance.F": "instance.F + 1" }, SCOPE);

		expect(BigInt(set.instance.F ?? "")).toBe(BigInt(FACTOR) + 1n);
	});

	test("copies a referenced value as written", () => {
		const set = runHook({ "params.KEY": "instance.F" }, SCOPE);

		expect(set.params.KEY).toBe(FACTOR);
	});
});
