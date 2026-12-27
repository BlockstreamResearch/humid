import { UserSharingIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import type { ConfirmationRenderer } from "@/common/Confirmation";
import { ConfirmationDetails, DetailsGroup } from "@/common/Confirmation/ConfirmationDetails";
import { ConfirmationActions, ConfirmationLayout } from "@/common/Confirmation/ConfirmationLayout";
import {
	ConfirmationSection,
	DappProvided,
	FactRow,
	TextBlock,
} from "@/common/Confirmation/ConfirmationParts";

import { Fingerprint, IdentitySection } from "../IdentityParts";

export const IDENTITY_SHARED_KEY_CONFIRMATION_KIND = "liquid.getIdentitySharedKey";

export type IdentitySharedKeyConfirmationData = {
	identity: string;
	index: number;
	kdfInfo: string;
	kdfInfoFingerprint: string;
	kdfInfoText?: string;
	kdfSalt: string;
	kind: typeof IDENTITY_SHARED_KEY_CONFIRMATION_KIND;
	network: string;
	theirPublicKey: string;
	theirPublicKeyFingerprint: string;
};

export function IdentitySharedKeyConfirmation({
	data,
	origin,
	onConfirm,
	onReject,
}: {
	data: IdentitySharedKeyConfirmationData;
	origin?: string;
	onConfirm: () => void;
	onReject: () => void;
}) {
	return (
		<ConfirmationLayout
			origin={origin}
			network={data.network}
			title="Derive a shared key"
			statement="The dapp asks for a key shared between its identity and another party. The key lets the dapp read what that party encrypts for this identity. Deriving the key moves no funds."
			footer={
				<ConfirmationActions confirmLabel="Derive" onReject={onReject} onConfirm={onConfirm} />
			}
		>
			<IdentitySection identity={data.identity} index={data.index} />
			<ConfirmationSection title="Other party">
				<div className="flex items-center gap-2.5 py-2.5">
					<HugeiconsIcon icon={UserSharingIcon} className="text-muted-foreground size-5 shrink-0" />
					<span className="flex min-w-0 flex-col gap-0.5">
						<Fingerprint value={data.theirPublicKeyFingerprint} />
						<DappProvided>Public key fingerprint, provided by the dapp</DappProvided>
					</span>
				</div>
			</ConfirmationSection>
			<TextBlock title="Purpose" byDapp>
				{data.kdfInfoText ?? (
					<span className="flex flex-col gap-1">
						<span className="text-muted-foreground text-xs">
							Not readable text. The fingerprint:
						</span>
						<Fingerprint value={data.kdfInfoFingerprint} />
					</span>
				)}
			</TextBlock>
			<ConfirmationDetails>
				<DetailsGroup>
					<FactRow label="Identity, as requested" value={data.identity} mono />
					<FactRow label="Other party's public key" value={data.theirPublicKey} mono />
					<FactRow label="Purpose, as hex" value={data.kdfInfo} mono />
					<FactRow label="Salt, as hex" value={data.kdfSalt || "None"} mono={data.kdfSalt !== ""} />
					<FactRow label="Key type" value="NIST P-256" />
					<FactRow label="Key derivation" value="HKDF-SHA256" />
				</DetailsGroup>
			</ConfirmationDetails>
		</ConfirmationLayout>
	);
}

export const identitySharedKeyConfirmationRenderer: ConfirmationRenderer = {
	kind: IDENTITY_SHARED_KEY_CONFIRMATION_KIND,
	render: ({ onConfirm, onDecline, request }) =>
		isIdentitySharedKeyConfirmationData(request.data) ? (
			<IdentitySharedKeyConfirmation
				data={request.data}
				origin={request.requester?.origin}
				onConfirm={() => onConfirm()}
				onReject={onDecline}
			/>
		) : null,
};

function isIdentitySharedKeyConfirmationData(
	data: unknown,
): data is IdentitySharedKeyConfirmationData {
	return (
		typeof data === "object" &&
		data !== null &&
		(data as { kind?: unknown }).kind === IDENTITY_SHARED_KEY_CONFIRMATION_KIND
	);
}
