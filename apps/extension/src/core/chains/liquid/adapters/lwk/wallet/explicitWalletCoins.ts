import type { ExternalUtxo } from "lwk_wasm";

import type { LwkWasmModule } from "../loadLwkWasm";
import { readExplicitWalletUtxos } from "./readExplicitWalletUtxos";
import { WalletCoins } from "./WalletCoins";

type LwkWollet = InstanceType<LwkWasmModule["Wollet"]>;

/** LWK never picks explicit coins itself, so they join a transaction as external ones. */
export function explicitWalletCoins(
	lwk: LwkWasmModule,
	wollet: LwkWollet,
	rawAssetIds: string[],
): ExternalUtxo[] {
	const transactions = new Map(
		wollet.transactions().map((walletTx) => [walletTx.txid().toString(), walletTx.tx()]),
	);

	return readExplicitWalletUtxos(wollet)
		.filter((coin) => rawAssetIds.includes(coin.rawAssetId))
		.map(
			(coin) =>
				new lwk.ExternalUtxo(
					coin.vout,
					transactions.get(coin.txid)!,
					WalletCoins.secretsOf(lwk, coin),
					wollet.maxWeightToSatisfy(),
					true,
				),
		);
}
