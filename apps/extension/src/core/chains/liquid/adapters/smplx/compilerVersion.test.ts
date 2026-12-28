import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";

import { SMPLX_COMPILER_VERSION } from "./compilerVersion";

describe("the compiler version the wallet claims", () => {
	const workspaceManifest = new URL("../../../../../../../../smplx/Cargo.toml", import.meta.url);

	function pinnedVersion(): string {
		const manifest = readFileSync(workspaceManifest, "utf8");
		const pin = /^simplicityhl\s*=\s*\{[^}]*version\s*=\s*"([^"]+)"/m.exec(manifest);

		if (!pin) {
			throw new Error(`No simplicityhl version pin found in ${workspaceManifest}`);
		}

		return pin[1];
	}

	it("matches the version the submodule's workspace pins", () => {
		expect(SMPLX_COMPILER_VERSION).toBe(pinnedVersion());
	});
});
