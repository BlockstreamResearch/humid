import { afterEach, describe, expect, setSystemTime, test } from "bun:test";

import { createPortfolioSyncEngine } from "./createPortfolioSyncEngine";

const DATA = { assets: [] } as never;
const START = 1_700_000_000_000;

function engineScanning(outcomes: ("fail" | "ok")[]) {
	let scans = 0;
	const engine = createPortfolioSyncEngine(async () => ({
		key: "account",
		scan: async () => {
			const outcome = outcomes[scans] ?? "ok";

			scans += 1;

			if (outcome === "fail") throw new Error("not listening yet");

			return DATA;
		},
	}));

	return { engine, scans: () => scans };
}

afterEach(() => setSystemTime());

describe("a portfolio sync", () => {
	test("that keeps failing is tried again after 5, 15, 30 and then 60 seconds", async () => {
		const { engine, scans } = engineScanning(["fail", "fail", "fail", "fail", "fail", "ok"]);
		const scansAt = async (seconds: number) => {
			setSystemTime(new Date(START + seconds * 1_000));
			await engine.getSnapshot();
			await Bun.sleep(0);

			return scans();
		};

		setSystemTime(new Date(START));
		expect((await engine.refresh()).error).toBe("not listening yet");

		expect(await scansAt(4)).toBe(1);
		expect(await scansAt(5)).toBe(2);
		expect(await scansAt(19)).toBe(2);
		expect(await scansAt(20)).toBe(3);
		expect(await scansAt(49)).toBe(3);
		expect(await scansAt(50)).toBe(4);
		expect(await scansAt(109)).toBe(4);
		expect(await scansAt(110)).toBe(5);
		expect(await scansAt(169)).toBe(5);
		expect(await scansAt(170)).toBe(6);
		expect((await engine.getSnapshot()).error).toBeNull();
	});

	test("that succeeded waits a minute before the next", async () => {
		const { engine, scans } = engineScanning(["ok"]);

		setSystemTime(new Date(START));
		await engine.refresh();
		setSystemTime(new Date(START + 30_000));
		await engine.getSnapshot();

		expect(scans()).toBe(1);
	});
});
