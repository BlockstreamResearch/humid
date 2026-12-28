import type { KnownAssets } from "@/common/Confirmation/ShownAsset";
import type { TransactionReceiptData } from "@/common/Confirmation/TransactionReceipt";

import { liquidChainLabel } from "../chains/LiquidChainRecord";
import { LIQUID_NATIVE_ASSET, type LiquidAssetMetadata } from "../domain/LiquidAsset";
import { liquidExplorerTxUrl } from "../presentation/liquidExplorerTxUrl";
import type { LiquidWalletAccount } from "./backends/LiquidWalletBackend";
import type { LiquidRpcMethodContext } from "./LiquidRpcContext";

export function accountNameOf(
	context: Pick<LiquidRpcMethodContext, "keyManagerState">,
	account: LiquidWalletAccount,
): string {
	const group =
		account.accountGroupId === undefined
			? undefined
			: context.keyManagerState.accountModel.accountGroups[account.accountGroupId];

	return group?.name ?? `Account ${account.accountGroupIndex ?? 0}`;
}

export async function readKnownAssets(
	context: Pick<LiquidRpcMethodContext, "readPortfolioSnapshot">,
	account: LiquidWalletAccount,
): Promise<KnownAssets> {
	const snapshot =
		account.accountGroupId === undefined
			? null
			: await context.readPortfolioSnapshot?.(account.accountGroupId, account.chainId);
	const held = (snapshot?.data.assets ?? [])
		.map((asset) => ({ ...asset, metadata: asset.metadata as LiquidAssetMetadata }))
		.filter(({ metadata }) => metadata.verified)
		.map(
			({ decimals, metadata: { issuerDomain }, rawAssetId, symbol }) =>
				[rawAssetId, { decimals, issuerDomain, ticker: symbol }] as const,
		);

	return {
		...Object.fromEntries(held),
		[account.rawPolicyAssetId]: {
			decimals: LIQUID_NATIVE_ASSET.decimals,
			ticker: LIQUID_NATIVE_ASSET.symbol,
		},
	};
}

export async function transactionReceipt(
	context: Pick<LiquidRpcMethodContext, "chain" | "readPortfolioSnapshot">,
	account: LiquidWalletAccount,
	{
		changes,
		feeSats,
		txid,
	}: { changes: TransactionReceiptData["changes"]; feeSats: string; txid?: string },
): Promise<TransactionReceiptData> {
	return {
		assets: await readKnownAssets(context, account),
		changes,
		explorerUrl:
			txid === undefined ? undefined : (liquidExplorerTxUrl(context.chain, txid) ?? undefined),
		fee: `${feeSats} sats`,
		network: liquidChainLabel(context.chain),
		txid,
	};
}
