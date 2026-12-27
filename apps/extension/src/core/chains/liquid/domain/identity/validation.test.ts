import { expect, test } from "bun:test";

import { parseLiquidSignIdentityParams, requireIdentityOrigin } from "./validation";

const sign = (identity: string, challenge: string) =>
	parseLiquidSignIdentityParams({ challenge, curve: "nist256p1", identity });

const DIGEST = "ab".repeat(32);

test("an identity signs only a 32-byte digest, which the wallet signs as given", () => {
	expect(sign("https://app.example.org", DIGEST).challenge).toBe(DIGEST);

	for (const challenge of ["4c6f67", `${DIGEST}00`, DIGEST.slice(2)]) {
		expect(() => sign("https://app.example.org", challenge)).toThrow(
			"Invalid signIdentity parameters.",
		);
	}
});

test("an identity is served only on the requesting page's own origin", () => {
	const origin = "https://app.example";

	for (const identity of [
		"https://app.example",
		"https://satoshi@app.example/login",
		"https://app.example:443/login",
	]) {
		expect(() => requireIdentityOrigin(identity, origin)).not.toThrow();
	}

	for (const identity of [
		"https://satoshi@other.example/login",
		"https://app.example:8443/login",
		"http://app.example/login",
		"ssh://satoshi@app.example",
		"blob:https://app.example/login",
		"not a uri",
	]) {
		expect(() => requireIdentityOrigin(identity, origin)).toThrow(
			expect.objectContaining({
				data: expect.objectContaining({ reason: "identity_origin_mismatch" }),
			}),
		);
	}

	expect(() => requireIdentityOrigin(origin, undefined)).toThrow();
});
