import type { AccountModelState } from "../model/account-model";
import { isLiveDappSession } from "../model/dapp-session";

export function connectedDappOrigins(accountModel: AccountModelState, now = Date.now()): string[] {
	return Object.values(accountModel.dappSessions)
		.filter((session) => isLiveDappSession(session, now))
		.map((session) => session.origin);
}
