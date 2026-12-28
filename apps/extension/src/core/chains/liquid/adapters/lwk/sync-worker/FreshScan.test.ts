import { afterEach, describe, expect, setSystemTime, test } from "bun:test";

import { FreshScan } from "./FreshScan";

const START = 1_700_000_000_000;

const ok = async () => {};
const failing = async () => {
	throw new Error("rate limited");
};

function counted(...answers: (() => Promise<void>)[]) {
	let count = 0;

	return {
		count: () => count,
		start: () => {
			count += 1;

			return answers[count - 1]!();
		},
	};
}

const fresh = () =>
	new FreshScan({ freshMs: 50, limitMs: 20, staleMs: 150, tooSlow: () => new Error("too slow") });

afterEach(() => setSystemTime());

describe("FreshScan", () => {
	test("requests within the fresh window share one scan", async () => {
		const scan = fresh();
		const { count, start } = counted(ok);

		await Promise.all([scan.run(start), scan.run(start)]);
		await scan.run(start);

		expect(count()).toBe(1);
	});

	test("a forced request, or one after expiring, scans again within the fresh window", async () => {
		const scan = fresh();
		const { count, start } = counted(ok, ok, ok);

		await scan.run(start);
		await scan.run(start, { force: true });
		expect(count()).toBe(2);

		scan.expire();
		await scan.run(start);
		await scan.run(start);
		expect(count()).toBe(3);
	});

	test("expiring during a scan makes the next request scan again", async () => {
		const scan = fresh();
		const { count, start } = counted(ok, ok);
		const running = scan.run(start);

		scan.expire();
		await running;
		await scan.run(start);

		expect(count()).toBe(2);
	});

	test("a recent scan stands in for a failed one, unless the request is forced", async () => {
		const scan = fresh();
		const { start } = counted(ok, failing, failing, failing);

		setSystemTime(new Date(START));
		await scan.run(start);
		setSystemTime(new Date(START + 60));
		await scan.run(start);

		await expect(scan.run(start, { force: true })).rejects.toThrow("rate limited");

		setSystemTime(new Date(START + 160));

		await expect(scan.run(start)).rejects.toThrow("rate limited");
	});

	test("a scan past the limit fails with the too-slow error", async () => {
		await expect(fresh().run(() => new Promise(() => {}))).rejects.toThrow("too slow");
	});
});
