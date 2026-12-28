import { afterAll, expect, mock, setSystemTime, test } from "bun:test";

const areas = { local: new Map<string, unknown>(), session: new Map<string, unknown>() };
let beforeSet = async () => {};

const storageArea = (area: Map<string, unknown>) => ({
	get: async (key: string | null) =>
		key === null ? Object.fromEntries(area) : area.has(key) ? { [key]: area.get(key) } : {},
	remove: async (keys: string | string[]) => {
		for (const key of [keys].flat()) area.delete(key);
	},
	set: async (items: Record<string, unknown>) => {
		await beforeSet();
		for (const [key, value] of Object.entries(items)) area.set(key, structuredClone(value));
	},
});

mock.module("webextension-polyfill", () => ({
	default: { storage: { local: storageArea(areas.local), session: storageArea(areas.session) } },
}));

const records = await import("./records");

mock.module("./records", () => ({
	...records,
	SECURE_VAULT_KDF: { ...records.SECURE_VAULT_KDF, iterations: 1_000 },
}));

const vault = await import("./index");
const { walletVaultBackground: wallet } = await import("../application/wallet-vault/background");

const PASSWORD = "correct horse";

afterAll(() => setSystemTime());

async function holdWrite() {
	const started = Promise.withResolvers<void>();
	const finished = Promise.withResolvers<void>();

	beforeSet = () => {
		started.resolve();

		return finished.promise;
	};

	const write = wallet.keyManager.updateState((state) => state);

	await started.promise;

	return { finish: finished.resolve, write };
}

test("a wallet is never created with a password shorter than the policy allows", async () => {
	await expect(vault.createSecureVault({ passphrase: "short" })).rejects.toThrow(
		"at least 8 characters",
	);
	expect((await vault.getSecureVaultStatus()).hasVault).toBe(false);

	await vault.createSecureVault({ passphrase: PASSWORD });
	await vault.lockSecureVault();
});

test("a sensitive action proves the password without unlocking anything", async () => {
	await expect(vault.verifySecureVaultPassphrase("wrong password")).rejects.toThrow(
		"Wrong password",
	);
	await vault.verifySecureVaultPassphrase(PASSWORD);

	expect((await vault.getSecureVaultStatus()).isUnlocked).toBe(false);
});

test("guesses sent all at once still count one by one, and the pause outlives the worker", async () => {
	const guesses = await Promise.allSettled(
		Array.from({ length: 7 }, () => vault.unlockSecureVault({ passphrase: "wrong password" })),
	);
	const reasons = guesses.map((guess) =>
		guess.status === "rejected" ? String((guess.reason as Error).message) : "unlocked",
	);

	expect(reasons.slice(0, 4).every((reason) => reason.startsWith("Wrong password"))).toBe(true);
	expect(reasons.slice(4).every((reason) => reason.startsWith("Too many"))).toBe(true);
	expect(areas.local.get("secure-vault:unlock-throttle")).toMatchObject({ failed: 5 });

	await expect(vault.unlockSecureVault({ passphrase: PASSWORD })).rejects.toThrow("Too many");

	setSystemTime(new Date(Date.now() + 31_000));

	await vault.unlockSecureVault({ passphrase: PASSWORD });

	expect((await vault.getSecureVaultStatus()).isUnlocked).toBe(true);
	expect(areas.local.has("secure-vault:unlock-throttle")).toBe(false);
});

test("a write that ends after a lock leaves the wallet locked", async () => {
	await wallet.reset();
	await wallet.create({ passphrase: PASSWORD, seedMaterial: "seed" });

	const { finish, write } = await holdWrite();

	await wallet.lock();
	finish();
	await write;

	expect(() => wallet.keyManager.getState()).toThrow("Wallet is locked");
	expect((await wallet.getStatus()).isUnlocked).toBe(false);

	await wallet.unlock({ passphrase: PASSWORD });

	expect((await wallet.getStatus()).isUnlocked).toBe(true);
});

test("a reset during a write leaves no wallet behind", async () => {
	const { finish, write } = await holdWrite();
	const reset = wallet.reset();

	// Without the wait, the reset would remove the records before this write ends.
	await Bun.sleep(10);
	finish();
	await Promise.all([reset, write]);

	expect([...areas.local.keys()]).toEqual([]);
	expect((await wallet.getStatus()).hasVault).toBe(false);
});
