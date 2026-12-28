import type { ConfirmationRenderer } from "@/common/Confirmation";
import { ConfirmationDetails, DetailsGroup } from "@/common/Confirmation/ConfirmationDetails";
import { ConfirmationActions, ConfirmationLayout } from "@/common/Confirmation/ConfirmationLayout";
import { FactRow } from "@/common/Confirmation/ConfirmationParts";

import { IdentitySection } from "../IdentityParts";

export const IDENTITY_PUBLIC_KEY_CONFIRMATION_KIND = "liquid.getIdentityPublicKey";

export type IdentityPublicKeyConfirmationData = {
	identity: string;
	index: number;
	kind: typeof IDENTITY_PUBLIC_KEY_CONFIRMATION_KIND;
	network: string;
};

export function IdentityPublicKeyConfirmation({
	data,
	origin,
	onConfirm,
	onReject,
}: {
	data: IdentityPublicKeyConfirmationData;
	origin?: string;
	onConfirm: () => void;
	onReject: () => void;
}) {
	return (
		<ConfirmationLayout
			origin={origin}
			network={data.network}
			title="Share an identity key"
			statement="The dapp asks for the public key of its identity. Sharing the key moves no funds and doesn't sign anything."
			footer={
				<ConfirmationActions confirmLabel="Share" onReject={onReject} onConfirm={onConfirm} />
			}
		>
			<IdentitySection identity={data.identity} index={data.index} />
			<ConfirmationDetails>
				<DetailsGroup>
					<FactRow label="Identity, as requested" value={data.identity} mono />
					<FactRow label="Key type" value="NIST P-256" />
				</DetailsGroup>
			</ConfirmationDetails>
		</ConfirmationLayout>
	);
}

export const identityPublicKeyConfirmationRenderer: ConfirmationRenderer = {
	kind: IDENTITY_PUBLIC_KEY_CONFIRMATION_KIND,
	render: ({ onConfirm, onDecline, request }) =>
		isIdentityPublicKeyConfirmationData(request.data) ? (
			<IdentityPublicKeyConfirmation
				data={request.data}
				origin={request.requester?.origin}
				onConfirm={() => onConfirm()}
				onReject={onDecline}
			/>
		) : null,
};

function isIdentityPublicKeyConfirmationData(
	data: unknown,
): data is IdentityPublicKeyConfirmationData {
	return (
		typeof data === "object" &&
		data !== null &&
		(data as { kind?: unknown }).kind === IDENTITY_PUBLIC_KEY_CONFIRMATION_KIND
	);
}
