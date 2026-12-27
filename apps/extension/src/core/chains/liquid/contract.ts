import type { ChainGroup } from "@/core/chains/application/ChainGroup";
import type { LiquidWalletRpcContext } from "@/core/chains/liquid/application/createLiquidRpcRouter";

import type {
	LiquidActivityPage,
	LiquidAssetBalance,
	LiquidUtxoSnapshot,
	ResolveLiquidWalletAccountInput,
} from "./application/backends/LiquidWalletBackend";
import type { LiquidChainRecord } from "./chains/LiquidChainRecord";
import type {
	LiquidEstimateMaxSendResult,
	LiquidSendTransferResult,
	LiquidTransferFee,
	LiquidTransferQuote,
	LiquidTransferReview,
} from "./domain/LiquidRpc";

export type LiquidReceiveAddress = {
	address: string;
	index: number;
	explicit: string;
};

export type LiquidPortfolio = {
	assets: LiquidAssetBalance[];
	utxos: LiquidUtxoSnapshot[];
};

export type LiquidScanTarget = {
	chain: LiquidChainRecord;
	descriptor: string;
};

export type LiquidPopupTransferInput = {
	amount: string;
	fee?: LiquidTransferFee;
	rawAssetId?: string;
	recipientAddress: string;
	sendAll?: boolean;
};

export type LiquidPopupTransferReview = LiquidTransferReview & {
	quotes: (LiquidTransferQuote & { targetBlocks: number })[];
};

export type LiquidPopupEstimateMaxSendInput = {
	rawAssetId?: string;
	recipientAddress: string;
};

export type LiquidAccountRuntime = {
	estimateMaxSend: (
		input: ResolveLiquidWalletAccountInput,
		estimate: LiquidPopupEstimateMaxSendInput,
	) => Promise<LiquidEstimateMaxSendResult>;
	getActivity: (
		input: ResolveLiquidWalletAccountInput,
		rawAssetId: string | null,
		cursor: string | null,
	) => Promise<LiquidActivityPage>;
	/** Drops every account's wallet log, for when accounts are removed. */
	forgetScans: () => Promise<void>;
	getReceiveAddress: (input: ResolveLiquidWalletAccountInput) => Promise<LiquidReceiveAddress>;
	inspectTransfer: (
		input: ResolveLiquidWalletAccountInput,
		transfer: LiquidPopupTransferInput,
	) => Promise<LiquidPopupTransferReview>;
	resolveAccountIdentifier: (input: ResolveLiquidWalletAccountInput) => Promise<string>;
	resolveScanTarget: (input: ResolveLiquidWalletAccountInput) => Promise<LiquidScanTarget>;
	/** A forced scan skips the recent result, for a refresh asked for by hand. */
	scanPortfolio: (
		target: LiquidScanTarget,
		options?: { force: boolean },
	) => Promise<LiquidPortfolio>;
	sendTransfer: (
		input: ResolveLiquidWalletAccountInput,
		transfer: LiquidPopupTransferInput,
	) => Promise<LiquidSendTransferResult>;
};

export type LiquidChainGroup = ChainGroup<LiquidWalletRpcContext, LiquidChainRecord> & {
	accountRuntime: LiquidAccountRuntime;
};
