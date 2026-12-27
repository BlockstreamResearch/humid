import { LIQUID_WALLET_DESCRIPTOR_CHANGED_EVENT } from "@humid/wallet-rpc";

import { getSecureVaultStatus } from "@/core/secure-vault/background";

import { getRegisteredWalletConnectNamespaces } from "../namespace-registry";
import { getWalletKitClientState } from "./state";

const WC_DELIVERABLE_EVENTS = new Set([
	"accountsChanged",
	"chainChanged",
	LIQUID_WALLET_DESCRIPTOR_CHANGED_EVENT,
]);

function chainsForScope(scope: { accounts: string[]; chains?: string[] }): string[] {
	if (scope.chains && scope.chains.length > 0) return scope.chains;

	return [...new Set(scope.accounts.map((account) => account.split(":").slice(0, 2).join(":")))];
}

/** Best effort: a session that fails never blocks the others or the state change behind the event. */
export async function emitWalletConnectWalletEvent(
	name: string,
	payload: { chainId?: string },
): Promise<void> {
	if (!WC_DELIVERABLE_EVENTS.has(name)) return;

	const walletKit = getWalletKitClientState();

	if (!walletKit) return;

	const sessions = Object.values(walletKit.getActiveSessions());

	if (sessions.length === 0) return;

	const namespaces = getRegisteredWalletConnectNamespaces();
	const unlocked = name === "accountsChanged" ? (await getSecureVaultStatus()).isUnlocked : true;

	await Promise.all(
		sessions.flatMap((session) =>
			namespaces.flatMap((namespace) => {
				const scope = session.namespaces[namespace];

				if (!scope || !scope.events.includes(name)) return [];

				const scopeChains = chainsForScope(scope);
				const chains =
					name === "chainChanged"
						? payload.chainId && scopeChains.includes(payload.chainId)
							? [payload.chainId]
							: []
						: scopeChains;

				return chains.map((chainId) => {
					const data =
						name === "chainChanged"
							? chainId
							: unlocked
								? scope.accounts.filter((account) => account.startsWith(`${chainId}:`))
								: [];

					return walletKit
						.emitSessionEvent({ chainId, event: { data, name }, topic: session.topic })
						.catch(() => undefined);
				});
			}),
		),
	);
}
