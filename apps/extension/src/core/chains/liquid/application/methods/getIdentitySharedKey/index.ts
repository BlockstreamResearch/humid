import type { KeyManagerState } from "@/core/key-manager/types";
import { createWalletMethod } from "@/core/wallet-methods/createWalletMethod";
import type { WalletRpcBaseContext } from "@/core/wallet-rpc/types";

import { type LiquidChainRecord, liquidChainLabel } from "../../../chains/LiquidChainRecord";
import {
	type LiquidGetIdentitySharedKeyResult,
	type ParsedLiquidGetIdentitySharedKeyParams,
} from "../../../domain/identity/types";
import {
	parseLiquidGetIdentitySharedKeyParams,
	requireIdentityOrigin,
} from "../../../domain/identity/validation";
import { LIQUID_WALLET_RPC_METHODS } from "../../../domain/LiquidRpc";
import type { LiquidIdentityBackend } from "../../backends/LiquidIdentityBackend";
import { fingerprintOf, readableText } from "../identityFacts";
import {
	IDENTITY_SHARED_KEY_CONFIRMATION_KIND,
	type IdentitySharedKeyConfirmationData,
} from "./IdentitySharedKeyConfirmation";

export type LiquidGetIdentitySharedKeyContext = WalletRpcBaseContext & {
	chain: LiquidChainRecord;
	identityBackend: LiquidIdentityBackend;
	keyManagerState: KeyManagerState;
};

export const getLiquidIdentitySharedKey = createWalletMethod<
	ParsedLiquidGetIdentitySharedKeyParams,
	LiquidGetIdentitySharedKeyContext,
	null,
	LiquidGetIdentitySharedKeyResult
>({
	confirmation: ({ context, params }) => ({
		confirmLabel: "Derive",
		data: {
			identity: params.identity,
			index: params.index,
			kdfInfo: params.kdfInfo,
			kdfInfoFingerprint: fingerprintOf(params.kdfInfo),
			kdfInfoText: readableText(params.kdfInfo),
			kdfSalt: params.kdfSalt,
			kind: IDENTITY_SHARED_KEY_CONFIRMATION_KIND,
			network: liquidChainLabel(context.chain),
			theirPublicKey: params.theirPublicKey,
			theirPublicKeyFingerprint: fingerprintOf(params.theirPublicKey),
		} satisfies IdentitySharedKeyConfirmationData,
		message: "A dapp wants to derive a key shared between its identity and another party.",
		title: "Derive a shared key?",
	}),
	execute: ({ context, params }) =>
		context.identityBackend.getIdentitySharedKey({
			...params,
			keyManagerState: context.keyManagerState,
		}),
	id: LIQUID_WALLET_RPC_METHODS.GET_IDENTITY_SHARED_KEY,
	parse: parseLiquidGetIdentitySharedKeyParams,
	review: ({ context, params }) => {
		requireIdentityOrigin(params.identity, context.requester?.origin);

		return null;
	},
});
