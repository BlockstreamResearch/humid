export const dappSessionsRpc = {
	methods: {
		list: "dappSessions.list",
		revoke: "dappSessions.revoke",
		setPolicy: "dappSessions.setPolicy",
	},
} as const;

export type ConnectedDappView = {
	sessionId: string;
	label: string;
	url: string;
	accountGroupIds: string[];
	chains: string[];
	methods: string[];
	methodPolicy: Record<string, boolean>;
	events: string[];
	connectedAt?: number;
};

export type DappSessionRevokeInput = { sessionId: string; accountGroupId: string };

export type DappSessionSetPolicyInput = {
	sessionId: string;
	methods: Record<string, boolean>;
};
