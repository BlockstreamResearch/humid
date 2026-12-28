import type { KnownAsset, KnownAssets } from "@/common/Confirmation/ShownAsset";
import type { PortfolioViewAsset } from "@/core/chains/application/PortfolioView";
import type { LiquidAssetMetadata } from "@/core/chains/liquid/domain/LiquidAsset";

export type SendableAsset = {
	amount: bigint;
	decimals: number;
	isNative: boolean;
	/** Absent while no registry entry proves the ticker and the decimals. */
	known?: KnownAsset;
	name: string;
	rawAssetId: string;
	symbol: string;
};

export function toSendableAssets(tokens: PortfolioViewAsset[]): SendableAsset[] {
	return tokens
		.map((token) => {
			const { isNative, issuerDomain, verified } = token.metadata as LiquidAssetMetadata;

			return {
				amount: token.amount,
				decimals: token.decimals,
				isNative,
				known: verified
					? { decimals: token.decimals, issuerDomain, ticker: token.symbol }
					: undefined,
				name: token.name,
				rawAssetId: token.id,
				symbol: token.symbol,
			};
		})
		.toSorted((left, right) => Number(right.isNative) - Number(left.isNative));
}

export function knownAssets(...assets: SendableAsset[]): KnownAssets {
	return Object.fromEntries(
		assets.flatMap(({ known, rawAssetId }) => (known ? [[rawAssetId, known]] : [])),
	);
}
