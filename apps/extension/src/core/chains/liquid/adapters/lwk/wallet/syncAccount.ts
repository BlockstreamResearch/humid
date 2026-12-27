import { logger } from "@/core/logger";
import {
	WALLET_RPC_ERROR_REASONS,
	WalletRpcResourceUnavailableError,
} from "@/core/wallet-rpc/errors";

import type { LiquidWalletAccount } from "../../../application/backends/LiquidWalletBackend";
import { loadLwkWasm } from "../loadLwkWasm";
import { getSyncWorkerClient } from "../sync-worker/createSyncWorkerClient";
import { SCAN_ERRORS } from "../sync-worker/scanErrors";
import { WalletLog } from "../sync-worker/WalletLog";
import { getLwkImplementation } from "./getLwkImplementation";
import { sentTransactions } from "./sentTransactions";

export async function scanAccount(account: LiquidWalletAccount): Promise<void> {
	try {
		const { updates } = await getSyncWorkerClient().scan({
			chain: account.chain,
			descriptor: account.descriptor,
		});

		WalletLog.replay(await loadLwkWasm(), updates, getLwkImplementation(account).wollet);

		await sentTransactions.applyTo(account);
	} catch (error) {
		logger.error("[liquid] Failed to sync the Liquid account", error);

		const message = error instanceof Error ? error.message : "";

		throw new WalletRpcResourceUnavailableError(
			SCAN_ERRORS.includes(message)
				? message
				: "Could not sync the Liquid wallet through the configured LWK blockchain backend.",
			undefined,
			WALLET_RPC_ERROR_REASONS.WALLET_SYNC_FAILED,
		);
	}
}
