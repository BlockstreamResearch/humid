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

let pages: PagePorts | null = null;

export function initWalletEventBroadcaster(pagePorts: PagePorts): void {
	pages = pagePorts;
}

export function emitWalletEvent(
	event: WalletBroadcastEventName,
	payload: WalletProviderEventPayload = {},
): void {
	pages?.emit(event, payload);
}
