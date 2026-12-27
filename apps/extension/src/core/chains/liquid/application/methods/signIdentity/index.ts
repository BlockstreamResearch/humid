import type { KeyManagerState } from "@/core/key-manager/types";
import { createWalletMethod } from "@/core/wallet-methods/createWalletMethod";
import type { WalletRpcBaseContext } from "@/core/wallet-rpc/types";

import { type LiquidChainRecord, liquidChainLabel } from "../../../chains/LiquidChainRecord";
import {
	type LiquidSignIdentityResult,
	type ParsedLiquidSignIdentityParams,
} from "../../../domain/identity/types";
import {
	parseLiquidSignIdentityParams,
	requireIdentityOrigin,
} from "../../../domain/identity/validation";
import { LIQUID_WALLET_RPC_METHODS } from "../../../domain/LiquidRpc";
import type { LiquidIdentityBackend } from "../../backends/LiquidIdentityBackend";
import { fingerprintOf, readableText } from "../identityFacts";
import {
	SIGN_IDENTITY_CONFIRMATION_KIND,
	type SignIdentityConfirmationData,
} from "./SignIdentityConfirmation";

export type LiquidSignIdentityContext = WalletRpcBaseContext & {
	chain: LiquidChainRecord;
	identityBackend: LiquidIdentityBackend;
	keyManagerState: KeyManagerState;
};

export const signLiquidIdentity = createWalletMethod<
	ParsedLiquidSignIdentityParams,
	LiquidSignIdentityContext,
	null,
	LiquidSignIdentityResult
>({
	confirmation: ({ context, params }) => ({
		confirmLabel: "Sign",
		data: {
			challenge: params.challenge,
			fingerprint: fingerprintOf(params.challenge),
			identity: params.identity,
			index: params.index,
			kind: SIGN_IDENTITY_CONFIRMATION_KIND,
			network: liquidChainLabel(context.chain),
			text: readableText(params.challenge),
		} satisfies SignIdentityConfirmationData,
		title: "Prove an identity?",
	}),
	execute: ({ context, params }) =>
		context.identityBackend.signIdentity({
			...params,
			keyManagerState: context.keyManagerState,
		}),
	id: LIQUID_WALLET_RPC_METHODS.SIGN_IDENTITY,
	parse: parseLiquidSignIdentityParams,
	review: ({ context, params }) => {
		requireIdentityOrigin(params.identity, context.requester?.origin);

		return null;
	},
});
