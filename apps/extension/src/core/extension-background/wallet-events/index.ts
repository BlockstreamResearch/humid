import type { PagePorts } from "@/core/extension-background/page-port";
import type {
	PegasusEventProtocolMap,
	WalletProviderEventPayload,
} from "@/core/extension-background/transport";
import type { EventProtocolListeners } from "@/helpers/background";

export type WalletBroadcastEventName = Exclude<
	keyof PegasusEventProtocolMap,
	EventProtocolListeners.ExtensionEvent
>;

/** The origins with a live session, or null while the wallet is locked. */
export type ReadConnectedOrigins = () => readonly string[] | null;

export class WalletEventBroadcaster {
	readonly #pages: PagePorts;
	readonly #readConnectedOrigins: ReadConnectedOrigins;
	#connected: ReadonlySet<string> = new Set();
	readonly #disconnected = new Set<string>();

	constructor(pages: PagePorts, readConnectedOrigins: ReadConnectedOrigins) {
		this.#pages = pages;
		this.#readConnectedOrigins = readConnectedOrigins;
	}

	/** An origin that lost its session still gets the next event, so it learns of the loss. */
	emit(event: WalletBroadcastEventName, payload: WalletProviderEventPayload = {}): void {
		this.refresh();
		this.#pages.emit(event, payload, new Set([...this.#connected, ...this.#disconnected]));
		this.#disconnected.clear();
	}

	refresh(): void {
		const origins = this.#readConnectedOrigins();

		if (origins === null) return;

		const connected = new Set(origins);

		for (const origin of this.#connected) {
			if (!connected.has(origin)) this.#disconnected.add(origin);
		}

		this.#connected = connected;
	}
}

let broadcaster: WalletEventBroadcaster | null = null;

export function initWalletEventBroadcaster(
	pages: PagePorts,
	readConnectedOrigins: ReadConnectedOrigins,
): WalletEventBroadcaster {
	broadcaster = new WalletEventBroadcaster(pages, readConnectedOrigins);

	return broadcaster;
}

export function emitWalletEvent(
	event: WalletBroadcastEventName,
	payload?: WalletProviderEventPayload,
): void {
	broadcaster?.emit(event, payload);
}
