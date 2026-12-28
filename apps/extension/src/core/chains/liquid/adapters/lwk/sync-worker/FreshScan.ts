export type FreshScanTiming = {
	/** A scan this recent is reused. */
	freshMs: number;
	/** A scan still running after this long fails with the too-slow error. */
	limitMs: number;
	/** A scan this recent stands in for a failed one. */
	staleMs: number;
	tooSlow: () => Error;
};

/** One wallet's scans: reused while fresh, shared while running, and kept through a short failure. */
export class FreshScan {
	readonly #timing: FreshScanTiming;
	#expiries = 0;
	#expiriesScanned = 0;
	#running: Promise<void> | null = null;
	#scannedAt = Number.NEGATIVE_INFINITY;

	constructor(timing: FreshScanTiming) {
		this.#timing = timing;
	}

	/** A forced run always scans, or shares the scan already running, and reports its failure. */
	async run(start: () => Promise<void>, { force = false } = {}): Promise<void> {
		const expired = this.#expiries !== this.#expiriesScanned;

		if (!force && !expired && this.#scannedWithin(this.#timing.freshMs)) return;

		try {
			await this.#withinLimit(this.#join(start));
		} catch (error) {
			if (force || !this.#scannedWithin(this.#timing.staleMs)) throw error;
		}
	}

	/** The next run scans, even when a scan running now succeeds. */
	expire(): void {
		this.#expiries += 1;
	}

	#scannedWithin(ms: number): boolean {
		return Date.now() - this.#scannedAt < ms;
	}

	#join(start: () => Promise<void>): Promise<void> {
		this.#running ??= this.#scan(start).finally(() => {
			this.#running = null;
		});

		return this.#running;
	}

	async #scan(start: () => Promise<void>): Promise<void> {
		const expiries = this.#expiries;

		await start();

		this.#expiriesScanned = expiries;
		this.#scannedAt = Date.now();
	}

	async #withinLimit(scan: Promise<void>): Promise<void> {
		let timer: ReturnType<typeof setTimeout> | undefined;
		const limit = new Promise<never>((_, reject) => {
			timer = setTimeout(() => reject(this.#timing.tooSlow()), this.#timing.limitMs);
		});

		try {
			await Promise.race([scan, limit]);
		} finally {
			clearTimeout(timer);
		}
	}
}
