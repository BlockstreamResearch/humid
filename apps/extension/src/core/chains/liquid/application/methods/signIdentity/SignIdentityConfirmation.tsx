import type { ConfirmationRenderer } from "@/common/Confirmation";
import { ConfirmationDetails, DetailsGroup } from "@/common/Confirmation/ConfirmationDetails";
import { ConfirmationActions, ConfirmationLayout } from "@/common/Confirmation/ConfirmationLayout";
import { FactRow, TextBlock } from "@/common/Confirmation/ConfirmationParts";

import { Fingerprint, IdentitySection } from "../IdentityParts";

export const SIGN_IDENTITY_CONFIRMATION_KIND = "liquid.signIdentity";

export type SignIdentityConfirmationData = {
	challenge: string;
	fingerprint: string;
	identity: string;
	index: number;
	kind: typeof SIGN_IDENTITY_CONFIRMATION_KIND;
	network: string;
	text?: string;
};

export function SignIdentityConfirmation({
	data,
	origin,
	onConfirm,
	onReject,
}: {
	data: SignIdentityConfirmationData;
	origin?: string;
	onConfirm: () => void;
	onReject: () => void;
}) {
	return (
		<ConfirmationLayout
			origin={origin}
			network={data.network}
			title="Prove an identity"
			statement="The dapp asks for a challenge signed with the identity key. Signing moves no funds."
			footer={<ConfirmationActions confirmLabel="Sign" onReject={onReject} onConfirm={onConfirm} />}
		>
			<IdentitySection identity={data.identity} index={data.index} />
			<TextBlock title="Challenge" byDapp>
				{data.text ?? (
					<span className="flex flex-col gap-1">
						<span className="text-muted-foreground text-xs">
							Not readable text. The fingerprint:
						</span>
						<Fingerprint value={data.fingerprint} />
					</span>
				)}
			</TextBlock>
			<ConfirmationDetails>
				<DetailsGroup>
					<FactRow label="Identity, as requested" value={data.identity} mono />
					<FactRow label="Challenge, as hex" value={data.challenge} mono />
					<FactRow label="Key type" value="NIST P-256" />
				</DetailsGroup>
			</ConfirmationDetails>
		</ConfirmationLayout>
	);
}

export const signIdentityConfirmationRenderer: ConfirmationRenderer = {
	kind: SIGN_IDENTITY_CONFIRMATION_KIND,
	render: ({ onConfirm, onDecline, request }) =>
		isSignIdentityConfirmationData(request.data) ? (
			<SignIdentityConfirmation
				data={request.data}
				origin={request.requester?.origin}
				onConfirm={() => onConfirm()}
				onReject={onDecline}
			/>
		) : null,
};

function isSignIdentityConfirmationData(data: unknown): data is SignIdentityConfirmationData {
	return (
		typeof data === "object" &&
		data !== null &&
		(data as { kind?: unknown }).kind === SIGN_IDENTITY_CONFIRMATION_KIND
	);
}
