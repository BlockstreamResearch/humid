import type { AccountGroupRecord } from "@/core/accounts/application/account-registry/model/account-group";
import type { AccountModelState } from "@/core/accounts/application/account-registry/model/account-model";
import type {
	AccountGroupId,
	ChainId,
	KeySourceId,
} from "@/core/accounts/application/account-registry/model/identifiers";
import { listAuthorizedAccountGroups } from "@/core/accounts/application/account-registry/operations/listAuthorizedAccountGroups";
import { resolveChainAccount } from "@/core/accounts/application/account-registry/operations/resolveChainAccount";
import type { KeyManagerState, UpdateKeyManagerState } from "@/core/key-manager/types";
import { WalletRpcUnauthorizedError } from "@/core/wallet-rpc/errors";

import type { LiquidChainRecord } from "../chains/LiquidChainRecord";
import { scopedAccountIdentifier } from "../domain/scopedAccountIdentifier";
import type { LiquidWalletAccount, LiquidWalletBackend } from "./backends/LiquidWalletBackend";

export type LiquidDappAccountTarget = {
	accountGroupId: AccountGroupId;
	accountGroupIndex: number;
	keySourceId?: KeySourceId;
};

export type LiquidDappAccountScope = {
	default: LiquidDappAccountTarget | null;
	origin: string;
	resolve: (accountIdentifier: string) => LiquidDappAccountTarget | null;
};

export type LiquidDappAccountResolution = {
	accountScope?: LiquidDappAccountScope;
	chain: LiquidChainRecord;
	keyManagerState: KeyManagerState;
	updateKeyManagerState?: UpdateKeyManagerState;
	walletBackend: LiquidWalletBackend;
};

export async function resolveDappAccount(
	context: LiquidDappAccountResolution,
	requestedAccountIdentifier?: string,
): Promise<LiquidWalletAccount> {
	const { accountScope, chain, keyManagerState, updateKeyManagerState, walletBackend } = context;

	if (!accountScope) {
		return walletBackend.resolveAccount({ chain, keyManagerState, updateKeyManagerState });
	}

	const target = requestedAccountIdentifier
		? accountScope.resolve(requestedAccountIdentifier)
		: accountScope.default;

	if (!target) {
		throw new WalletRpcUnauthorizedError(
			requestedAccountIdentifier ?? "account",
			requestedAccountIdentifier
				? `Account "${requestedAccountIdentifier}" is not authorized for this session.`
				: "No authorized account is available for this session.",
		);
	}

	const account = await walletBackend.resolveAccount({
		accountGroupId: target.accountGroupId,
		accountGroupIndex: target.accountGroupIndex,
		chain,
		keySourceId: target.keySourceId,
		keyManagerState,
		updateKeyManagerState,
	});

	return {
		...account,
		accountIdentifier: scopedAccountIdentifier(account.accountIdentifier, accountScope.origin),
	};
}

export function buildLiquidDappAccountScope(input: {
	accountGroupIds: readonly string[];
	accountModel: AccountModelState;
	chainId: ChainId;
	origin: string;
}): LiquidDappAccountScope {
	const { accountGroupIds, accountModel, chainId, origin } = input;

	const authorizedGroups = listAuthorizedAccountGroups(accountModel, accountGroupIds);
	const [defaultGroup] = authorizedGroups;

	const toTarget = (group: AccountGroupRecord): LiquidDappAccountTarget => ({
		accountGroupId: group.id,
		accountGroupIndex: group.groupIndex ?? 0,
		keySourceId: accountModel.wallets[group.walletId]?.keySourceId,
	});

	return {
		default: defaultGroup ? toTarget(defaultGroup) : null,
		origin,
		resolve: (accountIdentifier) => {
			const group = authorizedGroups.find((candidate) => {
				const chainAccount = resolveChainAccount({
					accountGroupId: candidate.id,
					accountModel,
					chainId,
				});

				return (
					chainAccount !== null &&
					scopedAccountIdentifier(chainAccount.accountIdentifier, origin) === accountIdentifier
				);
			});

			return group ? toTarget(group) : null;
		},
	};
}
