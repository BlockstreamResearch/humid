import type { AccountRegistry } from "@/core/accounts/application/account-registry/AccountRegistry";
import type { AccountModelState } from "@/core/accounts/application/account-registry/model/account-model";
import type { DappSessionRecord } from "@/core/accounts/application/account-registry/model/dapp-session";
import type {
	AccountGroupId,
	DappSessionId,
} from "@/core/accounts/application/account-registry/model/identifiers";
import {
	dappSessionsRpc,
	type ConnectedDappView,
	type DappSessionRevokeInput,
	type DappSessionSetPolicyInput,
} from "@/core/dapp-sessions/model";

import type { RequestHandlerMap } from "../transport";
import { emitWalletEvent } from "../wallet-events";
import { dappAuthorizationErrors } from "./errors";
import { preApprovedOnly } from "./methodPolicyPresentation";

export type DappSessionsHandlersDependencies = {
	getAccountModel: () => AccountModelState | null;
	registry: AccountRegistry;
	updateAccountModel: (
		update: (accountModel: AccountModelState) => AccountModelState,
	) => Promise<AccountModelState>;
};

export function createDappSessionsInternalHandlers(
	deps: DappSessionsHandlersDependencies,
): RequestHandlerMap {
	return {
		[dappSessionsRpc.methods.list]: () => buildConnectedDappViews(deps),
		[dappSessionsRpc.methods.revoke]: async (message) => {
			await applyRevoke(deps, parseRevokeInput(message.data));

			return buildConnectedDappViews(deps);
		},
		[dappSessionsRpc.methods.setPolicy]: async (message) => {
			await applySetPolicy(deps, parseSetPolicyInput(message.data));

			return buildConnectedDappViews(deps);
		},
	};
}

function buildConnectedDappViews(deps: DappSessionsHandlersDependencies): ConnectedDappView[] {
	const accountModel = deps.getAccountModel();

	if (!accountModel) {
		throw dappAuthorizationErrors.walletLocked("Unlock the wallet to view connected dapps.");
	}

	return Object.values(accountModel.dappSessions).map(toView);
}

async function applyRevoke(
	deps: DappSessionsHandlersDependencies,
	input: DappSessionRevokeInput,
): Promise<void> {
	let outcome = { revoked: false, sessionRemoved: false };

	await deps.updateAccountModel((model) => {
		const result = deps.registry.revokeAccountFromDappSession({
			accountGroupId: input.accountGroupId as AccountGroupId,
			accountModel: model,
			sessionId: input.sessionId as DappSessionId,
		});

		outcome = { revoked: result.revoked, sessionRemoved: result.sessionRemoved };

		return result.accountModel;
	});

	if (!outcome.revoked) return;

	emitWalletEvent("accountsChanged");
	if (outcome.sessionRemoved) emitWalletEvent("wallet_sessionChanged");
}

async function applySetPolicy(
	deps: DappSessionsHandlersDependencies,
	input: DappSessionSetPolicyInput,
): Promise<void> {
	let updated = false;

	await deps.updateAccountModel((model) => {
		const result = deps.registry.setDappSessionMethodPolicy({
			accountModel: model,
			methods: preApprovedOnly(input.methods),
			sessionId: input.sessionId as DappSessionId,
		});

		updated = result.updated;

		return result.accountModel;
	});

	if (updated) emitWalletEvent("wallet_sessionChanged");
}

function toView(session: DappSessionRecord): ConnectedDappView {
	return {
		sessionId: session.id,
		label: hostOf(session.origin) ?? session.origin,
		url: session.origin,
		accountGroupIds: [...session.scope.accountGroupIds],
		chains: [...session.scope.chains],
		methods: Object.keys(session.scope.methods),
		methodPolicy: { ...session.scope.methods },
		events: [...session.scope.events],
		connectedAt: session.createdAt,
	};
}

function parseRevokeInput(data: unknown): DappSessionRevokeInput {
	if (!isRecord(data)) {
		throw dappAuthorizationErrors.invalidParams("dappSessions.revoke params must be an object.");
	}

	if (typeof data.sessionId !== "string" || typeof data.accountGroupId !== "string") {
		throw dappAuthorizationErrors.invalidParams(
			"dappSessions.revoke requires a sessionId and an accountGroupId.",
		);
	}

	return { sessionId: data.sessionId, accountGroupId: data.accountGroupId };
}

function parseSetPolicyInput(data: unknown): DappSessionSetPolicyInput {
	if (!isRecord(data) || typeof data.sessionId !== "string" || !isRecord(data.methods)) {
		throw dappAuthorizationErrors.invalidParams(
			"dappSessions.setPolicy requires a sessionId and a methods map.",
		);
	}

	const methods: Record<string, boolean> = {};

	for (const [method, silent] of Object.entries(data.methods)) {
		if (typeof silent !== "boolean") {
			throw dappAuthorizationErrors.invalidParams("Each method policy value must be a boolean.");
		}

		methods[method] = silent;
	}

	return { sessionId: data.sessionId, methods };
}

function hostOf(url: string): string | undefined {
	try {
		return new URL(url).host;
	} catch {
		return undefined;
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
