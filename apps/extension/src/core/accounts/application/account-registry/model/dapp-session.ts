import type { AccountGroupId, ChainAccountId, ChainId, DappSessionId } from "./identifiers";
import type { TimestampMs } from "./time";

export type DappSessionScope = {
	accountGroupIds: AccountGroupId[];
	chainAccountIds: ChainAccountId[];
	chains: ChainId[];
	events: string[];
	methods: Record<string, boolean>;
};

export type DappSessionRecord = {
	createdAt: TimestampMs;
	expiresAt?: TimestampMs;
	id: DappSessionId;
	metadata?: Record<string, unknown>;
	origin: string;
	scope: DappSessionScope;
	updatedAt: TimestampMs;
};

export function isLiveDappSession(session: DappSessionRecord, now: number): boolean {
	return session.expiresAt === undefined || session.expiresAt > now;
}
