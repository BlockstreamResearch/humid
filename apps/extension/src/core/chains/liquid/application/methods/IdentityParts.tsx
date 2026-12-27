import { UserCircleIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { ConfirmationSection, TextBlock } from "@/common/Confirmation/ConfirmationParts";

export function IdentitySection({ identity, index }: { identity: string; index: number }) {
	const { name, scope } = describe(identity, index);

	return (
		<ConfirmationSection title="Identity">
			<div className="flex items-center gap-2.5 py-2.5">
				<HugeiconsIcon icon={UserCircleIcon} className="text-muted-foreground size-5 shrink-0" />
				<span className="flex min-w-0 flex-col gap-0.5">
					<span className="text-sm font-semibold break-all">{name}</span>
					<span className="text-muted-foreground text-xs break-all">{scope}</span>
				</span>
			</div>
		</ConfirmationSection>
	);
}

/** Text the dapp sent as hex, or the fingerprint of bytes that are not readable text. */
export function HexText({
	fingerprint,
	text,
	title,
}: {
	fingerprint: string;
	text?: string;
	title: string;
}) {
	return (
		<TextBlock title={title} byDapp>
			{text ?? (
				<span className="flex flex-col gap-1">
					<span className="text-muted-foreground text-xs">Not readable text. The fingerprint:</span>
					<Fingerprint value={fingerprint} />
				</span>
			)}
		</TextBlock>
	);
}

export function Fingerprint({ value }: { value: string }) {
	return (
		<span className="font-mono font-semibold tracking-wide">
			{value.match(/.{1,4}/g)?.join(" ")}
		</span>
	);
}

function describe(identity: string, index: number): { name: string; scope: string } {
	try {
		const url = new URL(identity);

		if (url.protocol === "https:" || url.protocol === "http:") {
			const path = url.pathname === "/" ? "" : ` · ${url.pathname}`;

			return {
				name: url.username ? decodeURIComponent(url.username) : "Identity for this dapp",
				scope: `Key ${index} for this dapp${path}`,
			};
		}
	} catch {}

	return { name: identity, scope: `Key ${index} for this identity` };
}
