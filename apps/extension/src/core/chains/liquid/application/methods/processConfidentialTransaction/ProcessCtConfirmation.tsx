import type { IntentPart, ShownConfirmation, ShownFlowRow } from "@humid/tx-manifest";
import { useState } from "react";

import type { ConfirmationRenderer } from "@/common/Confirmation";
import {
	AssetsGroup,
	ConfirmationDetails,
	count,
	DetailsGroup,
	DetailsRow,
} from "@/common/Confirmation/ConfirmationDetails";
import {
	ConfirmationActions,
	ConfirmationLayout,
	signLabel,
} from "@/common/Confirmation/ConfirmationLayout";
import {
	AmountRow,
	ConfirmationNote,
	ConfirmationSection,
} from "@/common/Confirmation/ConfirmationParts";
import { DEFAULT_TARGET_BLOCKS, FeeSpeedPicker } from "@/common/Confirmation/FeeSpeedPicker";
import { type KnownAssets, ShownAsset } from "@/common/Confirmation/ShownAsset";
import { issuanceNote } from "@/core/chains/liquid/presentation/issuanceNote";
import { UiButton } from "@/ui/UiButton/base";

export const PROCESS_CT_CONFIRMATION_KIND = "liquid.processConfidentialTransaction";

export type ProcessCtConfirmationData = {
	assets: KnownAssets;
	broadcast: boolean;
	kind: typeof PROCESS_CT_CONFIRMATION_KIND;
	network: string;
	speeds: { shown: ShownConfirmation; targetBlocks: number }[];
};

const ROW_KINDS = new Set(["address", "change", "data", "program", "taproot", "wallet"]);

const ORIGINS = new Set(["computed", "dapp", "verified"]);

const UNSIGNED = /^\d+$/;
const SIGNED = /^-?\d+$/;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function provenanced(value: unknown, carries: (held: unknown) => boolean): boolean {
	return isRecord(value) && ORIGINS.has(value.origin as string) && carries(value.value);
}

const provenancedString = (value: unknown): boolean =>
	provenanced(value, (held) => typeof held === "string");
const provenancedBoolean = (value: unknown): boolean =>
	provenanced(value, (held) => typeof held === "boolean");
const provenancedAmount = (value: unknown, pattern: RegExp): boolean =>
	provenanced(value, (held) => typeof held === "string" && pattern.test(held));

function everyRow(value: unknown, row: (entry: unknown) => boolean): boolean {
	return Array.isArray(value) && value.every((entry) => row(entry));
}

export function isProcessCtConfirmationData(value: unknown): value is ProcessCtConfirmationData {
	if (!isRecord(value) || value.kind !== PROCESS_CT_CONFIRMATION_KIND) {
		return false;
	}

	if (
		typeof value.broadcast !== "boolean" ||
		typeof value.network !== "string" ||
		!isRecord(value.assets) ||
		!Object.values(value.assets).every(
			(known) =>
				isRecord(known) &&
				typeof known.ticker === "string" &&
				typeof known.decimals === "number" &&
				(known.issuerDomain === undefined ||
					known.issuerDomain === null ||
					typeof known.issuerDomain === "string"),
		)
	) {
		return false;
	}

	return (
		Array.isArray(value.speeds) &&
		value.speeds.length > 0 &&
		value.speeds.every(
			(speed) => isRecord(speed) && typeof speed.targetBlocks === "number" && isShown(speed.shown),
		)
	);
}

function isShown(shown: unknown): boolean {
	return (
		isRecord(shown) &&
		provenancedString(shown.account) &&
		provenancedString(shown.action) &&
		provenancedString(shown.protocol) &&
		provenancedString(shown.feeAsset) &&
		provenancedAmount(shown.feeSats, UNSIGNED) &&
		everyRow(
			shown.netEffect,
			(row) => isRecord(row) && provenancedString(row.asset) && provenancedAmount(row.sats, SIGNED),
		) &&
		everyRow(shown.inputs, isFlowRow) &&
		everyRow(
			shown.issuances,
			(row) =>
				isRecord(row) &&
				typeof row.index === "number" &&
				(row.kind === "new" || row.kind === "reissue") &&
				provenancedString(row.asset) &&
				provenancedString(row.token) &&
				provenancedAmount(row.sats, UNSIGNED) &&
				provenancedAmount(row.tokenSats, UNSIGNED),
		) &&
		everyRow(shown.outputs, isFlowRow) &&
		everyRow(
			shown.programs,
			(row) =>
				isRecord(row) &&
				provenancedString(row.address) &&
				provenancedString(row.cmr) &&
				provenancedString(row.tapleafHash) &&
				provenancedString(row.utxoType) &&
				provenancedBoolean(row.verified),
		) &&
		everyRow(
			shown.blindedAmounts,
			(row) => isRecord(row) && provenancedString(row.id) && provenancedString(row.decidedBy),
		) &&
		everyRow(
			shown.publishedAmounts,
			(row) => isRecord(row) && provenancedString(row.id) && provenancedString(row.reason),
		) &&
		(shown.summary === undefined || provenanced(shown.summary, isIntent))
	);
}

function isIntent(parts: unknown): boolean {
	return everyRow(
		parts,
		(part) =>
			isRecord(part) &&
			(typeof part.text === "string" ||
				(typeof part.asset === "string" &&
					/^[0-9a-f]{64}$/.test(part.asset) &&
					(part.sats === undefined ||
						(typeof part.sats === "string" && UNSIGNED.test(part.sats))))),
	);
}

function isFlowRow(row: unknown): boolean {
	return (
		isRecord(row) &&
		ROW_KINDS.has(row.kind as string) &&
		provenancedString(row.asset) &&
		provenancedAmount(row.sats, UNSIGNED) &&
		(row.label === undefined || provenancedString(row.label)) &&
		(row.name === undefined || provenancedString(row.name)) &&
		(row.address === undefined || provenancedString(row.address)) &&
		(row.outputKey === undefined || provenancedString(row.outputKey)) &&
		(row.dataBytes === undefined || typeof row.dataBytes === "number")
	);
}

export function ProcessCtConfirmation({
	busy = false,
	data,
	origin,
	onConfirm,
	onReject,
}: {
	busy?: boolean;
	data: ProcessCtConfirmationData;
	origin?: string;
	onConfirm: (choice: { targetBlocks: number }) => void;
	onReject: () => void;
}) {
	const [targetBlocks, setTargetBlocks] = useState(DEFAULT_TARGET_BLOCKS);
	const { shown } =
		data.speeds.find((speed) => speed.targetBlocks === targetBlocks) ?? data.speeds.at(-1)!;
	const assetOf = (id: string) => ShownAsset.of(id, data.assets);
	const amountOf = ({ value }: { value: string }, asset: { value: string }) =>
		assetOf(asset.value).amountWithLabel(BigInt(value));

	return (
		<ConfirmationLayout
			origin={origin}
			network={data.network}
			title={readable(shown.action.value)}
			statement={shown.summary && intentText(shown.summary.value, assetOf)}
			statementByDapp={shown.summary === undefined ? undefined : "Described by the dapp"}
			footer={
				<ConfirmationActions
					signer={`Signing with ${shown.account.value}`}
					confirmLabel={signLabel(data.broadcast, busy)}
					busy={busy}
					onReject={onReject}
					onConfirm={() => onConfirm({ targetBlocks })}
				/>
			}
		>
			<ConfirmationSection title="Balance changes">
				{shown.netEffect.map((effect) => (
					<AmountRow
						key={effect.asset.value}
						asset={assetOf(effect.asset.value)}
						units={BigInt(effect.sats.value)}
					/>
				))}
			</ConfirmationSection>
			<FeeSpeedPicker
				value={targetBlocks}
				fees={data.speeds.map((speed) => ({
					feeSats: speed.shown.feeSats.value,
					targetBlocks: speed.targetBlocks,
				}))}
				onChange={setTargetBlocks}
			/>
			{shown.issuances.map((issuance) => (
				<ConfirmationNote key={issuance.asset.value} tone="warning">
					{issuanceNote(issuance.index + 1, {
						minted: amountOf(issuance.sats, issuance.asset),
						reissues: issuance.kind === "reissue",
						tokens:
							issuance.tokenSats.value === "0"
								? undefined
								: amountOf(issuance.tokenSats, issuance.token),
					})}
				</ConfirmationNote>
			))}
			{shown.publishedAmounts[0] !== undefined && (
				<ConfirmationNote>{sentence(shown.publishedAmounts[0].reason.value)}</ConfirmationNote>
			)}
			{!data.broadcast && (
				<ConfirmationNote>
					The wallet signs the transaction and hands the result back to the dapp to send.
				</ConfirmationNote>
			)}
			<ConfirmationDetails
				summary={`${count(shown.inputs.length, "input")} · ${count(shown.outputs.length, "output")}`}
			>
				<DetailsGroup title="Inputs">
					{shown.inputs.map((row, at) => (
						// oxlint-disable-next-line react/no-array-index-key -- the list never reorders
						<FlowDetailsRow key={at} index={at + 1} row={row} assetOf={assetOf} />
					))}
				</DetailsGroup>
				<DetailsGroup title="Outputs">
					{shown.outputs.map((row, at) => (
						// oxlint-disable-next-line react/no-array-index-key -- the list never reorders
						<FlowDetailsRow key={at} index={at + 1} row={row} assetOf={assetOf} />
					))}
				</DetailsGroup>
				{shown.programs.length > 0 && (
					<DetailsGroup title="Contracts">
						{shown.programs.map((program) => (
							<DetailsRow
								key={program.address.value}
								label={readable(program.utxoType.value)}
								note={program.cmr.value}
								value={program.verified.value ? "On-chain" : "New"}
							/>
						))}
					</DetailsGroup>
				)}
				<AssetsGroup assets={assetIdsOf(shown).map(assetOf)} />
			</ConfirmationDetails>
		</ConfirmationLayout>
	);
}

function FlowDetailsRow({
	index,
	row,
	assetOf,
}: {
	index: number;
	row: ShownFlowRow;
	assetOf: (id: string) => ShownAsset;
}) {
	const amount = assetOf(row.asset.value).amountWithLabel(BigInt(row.sats.value));
	const labelled =
		row.label === undefined ? {} : { note: `dapp: ${row.label.value}`, noteByDapp: true };

	switch (row.kind) {
		case "wallet": {
			return <DetailsRow index={index} label="This account" value={amount} {...labelled} />;
		}

		case "change": {
			return <DetailsRow index={index} label="This account, change" value={amount} {...labelled} />;
		}

		case "taproot": {
			return (
				<DetailsRow
					address={row.outputKey?.value}
					addressByDapp
					index={index}
					label="Taproot output"
					value={amount}
					{...labelled}
				/>
			);
		}

		case "data": {
			return (
				<DetailsRow
					index={index}
					label={row.label?.value ?? readable(row.name?.value ?? "Data")}
					note="Provided by the dapp"
					noteByDapp
					value={`${row.dataBytes ?? 0} bytes`}
				/>
			);
		}

		// The dapp names its outputs, so a payment elsewhere gets a label only the wallet writes.
		case "address": {
			const named = row.label?.value ?? (row.name && readable(row.name.value));

			return (
				<DetailsRow
					address={row.address?.value}
					addressByDapp={row.address?.origin === "dapp"}
					index={index}
					label="Not this account"
					note={named === undefined ? undefined : `dapp: ${named}`}
					noteByDapp
					value={amount}
				/>
			);
		}

		default: {
			return (
				<DetailsRow
					address={row.address?.value}
					addressByDapp={row.address?.origin === "dapp"}
					index={index}
					label={readable(row.name?.value ?? "")}
					value={amount}
					{...labelled}
				/>
			);
		}
	}
}

/** The summary can name an asset that the transaction does not move. */
function assetIdsOf(shown: ShownConfirmation): string[] {
	return [
		...[...shown.netEffect, ...shown.inputs, ...shown.outputs].map((row) => row.asset.value),
		...shown.issuances.flatMap(({ asset, token, tokenSats }) =>
			tokenSats.value === "0" ? [asset.value] : [asset.value, token.value],
		),
		...(shown.summary?.value ?? []).flatMap((part) => ("asset" in part ? [part.asset] : [])),
	];
}

function intentText(parts: IntentPart[], assetOf: (id: string) => ShownAsset): string {
	return parts
		.map((part) => {
			if ("text" in part) return part.text;

			const asset = assetOf(part.asset);

			return part.sats === undefined ? asset.label : asset.amountWithLabel(BigInt(part.sats));
		})
		.join("");
}

export function ProcessCtUnreadable({
	origin,
	network,
	onClose,
}: {
	origin?: string;
	network?: string;
	onClose: () => void;
}) {
	return (
		<ConfirmationLayout
			origin={origin}
			network={network}
			title="This request can't be shown"
			statement="The wallet could not read what the dapp asked for, so nothing was signed or sent."
			footer={
				<UiButton type="button" variant="outline" className="h-11" onClick={onClose}>
					Close
				</UiButton>
			}
		/>
	);
}

function sentence(clause: string): string {
	return `${clause.charAt(0).toUpperCase()}${clause.slice(1)}.`;
}

// Terms written as they are, separators included.
const KEPT_TERM = /(op_return)/i;

export function readable(name: string): string {
	const words = name
		.replaceAll(/([a-z0-9])([A-Z])/g, "$1 $2")
		.split(KEPT_TERM)
		.map((part) => (KEPT_TERM.test(part) ? part : part.replaceAll(/[_-]+/g, " ")))
		.join("")
		.trim()
		.toLowerCase();

	return KEPT_TERM.test(words.split(" ")[0] ?? "")
		? words
		: words.charAt(0).toUpperCase() + words.slice(1);
}

export const processCtConfirmationRenderer: ConfirmationRenderer = {
	kind: PROCESS_CT_CONFIRMATION_KIND,
	render: ({ busy, onConfirm, onDecline, request }) => {
		const data: unknown = request.data;

		if (!isRecord(data) || data.kind !== PROCESS_CT_CONFIRMATION_KIND) {
			return null;
		}

		return isProcessCtConfirmationData(data) ? (
			<ProcessCtConfirmation
				busy={busy}
				data={data}
				origin={request.requester?.origin}
				onConfirm={onConfirm}
				onReject={onDecline}
			/>
		) : (
			<ProcessCtUnreadable
				origin={request.requester?.origin}
				network={typeof data.network === "string" ? data.network : undefined}
				onClose={onDecline}
			/>
		);
	},
};
