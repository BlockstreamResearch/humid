import { describe, expect, test } from "bun:test";

import { scopedAccountIdentifier } from "./scopedAccountIdentifier";

const GLOBAL = "bip122:1466275836220db2944ca059a3a10ef6:b781-7bc7-db64-c3de-3937-7eb7-c9ab-f799";

describe("scopedAccountIdentifier", () => {
	test("matches the ELIP-0207 example values", () => {
		expect(scopedAccountIdentifier(GLOBAL, "https://app.example")).toBe(
			"bip122:1466275836220db2944ca059a3a10ef6:28dd-b5cf-3ce8-7b7d-52aa-4c78-9a72-334f",
		);
		expect(scopedAccountIdentifier(GLOBAL, "https://other.example")).toBe(
			"bip122:1466275836220db2944ca059a3a10ef6:e2b9-63b3-3680-4093-2042-7b1a-a4c7-d94d",
		);
	});
});
