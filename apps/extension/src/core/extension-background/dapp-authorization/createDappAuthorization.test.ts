import { expect, test } from "bun:test";

import { AccountRegistry } from "@/core/accounts/application/account-registry/AccountRegistry";
import type { AccountModelState } from "@/core/accounts/application/account-registry/model/account-model";
import type { AccountGroupId } from "@/core/accounts/application/account-registry/model/identifiers";
import { HUMID_METHOD_POLICY_PROPERTY } from "@/core/caip25";
import { buildLiquidDappAccountScope } from "@/core/chains/liquid/application/dappAccountScope";

import { createDappAuthorization } from "./createDappAuthorization";

function withAccounts(
	registry: AccountRegistry,
	chainId: string,
	ids: string[],
): AccountModelState {
	const { accountModel } = registry.createLocalRootAccountModel();
	const [root] = Object.values(accountModel.accountGroups);

	return {
		...accountModel,
		accountGroups: Object.fromEntries(
			ids.map((id, groupIndex) => [id, { ...root, chainAccountIds: [id], groupIndex, id }]),
		),
		chainAccounts: Object.fromEntries(
			ids.map((id) => [
				id,
				{ accountGroupId: id, accountIdentifier: `${chainId}:${id}`, chainId, id },
			]),
		),
	} as unknown as AccountModelState;
}

function grantingEverything(model: AccountModelState): AccountModelState {
	return {
		...model,
		dappSessions: Object.fromEntries(
			Object.entries(model.dappSessions).map(([id, session]) => [
				id,
				{
					...session,
					scope: {
						...session.scope,
						methods: Object.fromEntries(Object.keys(session.scope.methods).map((m) => [m, true])),
					},
				},
			]),
		),
	};
}

test("locked requests wait for unlock, then reject without approval or dispatch if it is dismissed, and locked reads reject without waiting", async () => {
	let confirmations = 0;
	let unlockWaits = 0;
	const authorization = createDappAuthorization({
		registry: new AccountRegistry(),
		getAccountModel: () => null,
		confirm: async () => {
			confirmations++;
			return { approved: true };
		},
		dispatch: async () => {
			throw new Error("Locked request must not dispatch");
		},
		resolveSupportedScope: () => ({
			chains: ["liquid:testnet"],
			events: [],
			methods: ["getBalance"],
		}),
		scopeAccountIdentifier: (id) => id,
		updateAccountModel: async () => {
			throw new Error("Locked request must not update accounts");
		},
		waitForUnlock: async () => {
			unlockWaits++;
		},
	});
	const origin = "https://example.org";
	const params = {
		requiredScopes: { "liquid:testnet": { methods: ["getBalance"], notifications: [] } },
	};
	const requests = [
		() =>
			authorization.invokeMethod({
				origin,
				params: { scope: "liquid:testnet", request: { method: "signMessage" } },
			}),
		() => authorization.createSession({ origin, params }),
		() => authorization.addChain({ origin, params: { chainId: "liquid:testnet" } }),
		() => authorization.switchChain({ origin, params: { chainId: "liquid:testnet" } }),
	];
	await Promise.all(
		requests.map((request) => expect(request()).rejects.toMatchObject({ code: 4900 })),
	);
	expect(confirmations).toBe(0);
	expect(unlockWaits).toBe(requests.length);
	expect(authorization.getSession({ origin })).toEqual({ sessionScopes: {} });

	await expect(
		authorization.invokeMethod({
			origin,
			params: { scope: "liquid:testnet", request: { method: "getBalance" } },
		}),
	).rejects.toMatchObject({ code: 4900 });
	expect(unlockWaits).toBe(requests.length);
});

test("an approval grants no-prompt use of reads only, and a stored grant to sign or spend is never honoured", async () => {
	const chain = "liquid:testnet";
	const methods = ["getBalance", "sendTransfer", "signPset"];
	const origin = "https://example.org";
	const registry = new AccountRegistry();
	let model = registry.createLocalRootAccountModel().accountModel;
	const dispatched: Record<string, boolean>[] = [];
	const authorization = createDappAuthorization({
		registry,
		getAccountModel: () => model,
		confirm: async <T>() => ({
			approved: true,
			result: {
				grantedAccountGroupIds: Object.keys(model.accountGroups),
				grantedMethods: methods,
			} as T,
		}),
		dispatch: async ({ grantedMethods }) => {
			dispatched.push(grantedMethods);

			return null;
		},
		resolveSupportedScope: () => ({ chains: [chain], events: [], methods }),
		scopeAccountIdentifier: (id) => id,
		updateAccountModel: async (update) => (model = update(model)),
		waitForUnlock: async () => {},
	});
	const readsOnly = { getBalance: true, sendTransfer: false, signPset: false };

	const session = await authorization.createSession({
		origin,
		params: { requiredScopes: { [chain]: { methods, notifications: [] } } },
	});

	expect(session.scopedProperties?.[chain]?.[HUMID_METHOD_POLICY_PROPERTY]).toEqual(readsOnly);

	model = grantingEverything(model);
	await authorization.invokeMethod({
		origin,
		params: { scope: chain, request: { method: "sendTransfer" } },
	});

	expect(dispatched).toEqual([readsOnly]);
});

test("only a connected dapp may ask to add a network", async () => {
	const chain = "liquid:testnet";
	const origin = "https://example.org";
	const registry = new AccountRegistry();
	let model = registry.createLocalRootAccountModel().accountModel;
	const asked: unknown[] = [];
	let prepared = 0;
	const authorization = createDappAuthorization({
		registry,
		getAccountModel: () => model,
		confirm: async <T>(request: { data?: unknown }) => {
			asked.push(request.data);

			return {
				approved: true,
				result: {
					grantedAccountGroupIds: Object.keys(model.accountGroups),
					grantedMethods: ["getBalance"],
				} as T,
			};
		},
		dispatch: async () => null,
		prepareChainAddition: async () => {
			prepared++;

			return {
				backendUrl: "https://esplora.example.org",
				commit: async () => "liquid:custom",
				name: "Dapp regtest",
				network: "regtest",
				waterfalls: false,
			};
		},
		resolveSupportedScope: () => ({ chains: [chain], events: [], methods: ["getBalance"] }),
		scopeAccountIdentifier: (id) => id,
		updateAccountModel: async (update) => (model = update(model)),
		waitForUnlock: async () => {},
	});
	const addChain = () => authorization.addChain({ origin, params: {} });

	await expect(addChain()).rejects.toMatchObject({ code: 4100 });
	expect({ asked: asked.length, prepared }).toEqual({ asked: 0, prepared: 0 });

	await authorization.createSession({
		origin,
		params: { requiredScopes: { [chain]: { methods: ["getBalance"], notifications: [] } } },
	});

	expect(await addChain()).toEqual({ chainId: "liquid:custom" });
	expect(asked.at(-1)).toMatchObject({ kind: "dappAddChain", name: "Dapp regtest", origin });
});

test("a session lists each account by the identifier scoped to the dapp's origin", async () => {
	const chain = "liquid:testnet";
	const origin = "https://example.org";
	const registry = new AccountRegistry();
	let model = registry.createLocalRootAccountModel().accountModel;
	const authorization = createDappAuthorization({
		registry,
		getAccountModel: () => model,
		confirm: async <T>() => ({
			approved: true,
			result: {
				grantedAccountGroupIds: Object.keys(model.accountGroups),
				grantedMethods: ["getBalance"],
			} as T,
		}),
		dispatch: async () => null,
		resolveConnectedAccountIds: async () => ["liquid:testnet:global"],
		resolveSupportedScope: () => ({ chains: [chain], events: [], methods: ["getBalance"] }),
		scopeAccountIdentifier: (accountIdentifier, scopedTo) => `${accountIdentifier}@${scopedTo}`,
		updateAccountModel: async (update) => (model = update(model)),
		waitForUnlock: async () => {},
	});

	const session = await authorization.createSession({
		origin,
		params: { requiredScopes: { [chain]: { methods: ["getBalance"], notifications: [] } } },
	});

	expect(session.sessionScopes[chain]?.accounts).toEqual([`liquid:testnet:global@${origin}`]);
});

test("a session lists first the account that requests run on, and never an unauthorized selection", async () => {
	const chain = "liquid:testnet";
	const origin = "https://example.org";
	const registry = new AccountRegistry();
	let model = withAccounts(registry, chain, ["A", "B", "C"]);
	const authorization = createDappAuthorization({
		registry,
		getAccountModel: () => model,
		confirm: async <T>() => ({
			approved: true,
			result: { grantedAccountGroupIds: ["A", "B"], grantedMethods: ["getBalance"] } as T,
		}),
		dispatch: async ({ accountGroupIds, chainId }) =>
			buildLiquidDappAccountScope({ accountGroupIds, accountModel: model, chainId, origin }).default
				?.accountGroupId,
		resolveConnectedAccountIds: async (chainId, accountGroupIds) =>
			accountGroupIds.map((id) => `${chainId}:${id}`),
		resolveSupportedScope: () => ({ chains: [chain], events: [], methods: ["getBalance"] }),
		scopeAccountIdentifier: (id) => id,
		updateAccountModel: async (update) => (model = update(model)),
		waitForUnlock: async () => {},
	});

	for (const [selected, listed] of [
		["A", ["A", "B"]],
		["B", ["B", "A"]],
		["C", ["A", "B"]],
	] as const) {
		model = { ...model, selectedAccountGroupId: selected as AccountGroupId };
		const accounts = listed.map((id) => `${chain}:${id}`);

		// oxlint-disable-next-line no-await-in-loop -- each round reads the selection set above
		const created = await authorization.createSession({
			origin,
			params: { requiredScopes: { [chain]: { methods: ["getBalance"], notifications: [] } } },
		});
		// oxlint-disable-next-line no-await-in-loop -- as above
		const ranOn = await authorization.invokeMethod({
			origin,
			params: { scope: chain, request: { method: "getBalance" } },
		});

		expect(created.sessionScopes[chain]?.accounts).toEqual(accounts);
		expect(authorization.getSession({ origin }).sessionScopes[chain]?.accounts).toEqual(accounts);
		expect(ranOn).toBe(listed[0]);
	}
});
