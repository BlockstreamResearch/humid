import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";

import { ProcessCtConfirmation, ProcessCtUnreadable } from "./ProcessCtConfirmation";
import { LENDING_OFFER, PAYEE_ADDRESS, RECEIPT, USDT } from "./processCtFixtures";

const meta = {
	title: "Dapp/ContractActionConfirmation",
	component: ProcessCtConfirmation,
	args: {
		data: LENDING_OFFER,
		origin: "https://app.lending.example",
		onConfirm: fn(),
		onReject: fn(),
	},
} satisfies Meta<typeof ProcessCtConfirmation>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	play: async ({ args, canvasElement }) => {
		const canvas = within(canvasElement);

		await expect(canvas.getByRole("heading", { name: "Create offer" })).toBeVisible();
		await expect(canvas.getByText("Described by the dapp")).toBeVisible();
		await expect(
			canvas.getByText("Lend out 100 USDt against 0.005 L-BTC of collateral."),
		).toBeVisible();
		await expect(canvas.getByText("−0.00500052")).toBeVisible();
		await expect(canvas.getByText("Unknown asset, raw units")).toBeVisible();
		await expect(canvas.getByText("52 sats")).toBeVisible();
		await expect(
			canvas.getByText(/^Input 2 issues a new asset: 1 .* will get minted\.$/),
		).toBeVisible();
		await userEvent.click(canvas.getByRole("radio", { name: /slow/i }));
		await expect(canvas.getByText("−0.00500026")).toBeVisible();
		await expect(canvas.getByText("Signing with Account 0")).toBeVisible();

		await expect(canvas.getAllByText("Lending contract")[0]).toBeVisible();
		await expect(canvas.getByText("This account, change")).toBeVisible();
		await expect(canvas.getByText("50 bytes")).toBeVisible();
		await expect(canvas.getByText("Not this account")).toBeVisible();
		await expect(canvas.getByText("dapp: Lender payout")).toBeVisible();
		await expect(canvas.getByText("dapp: Collateral held until repayment")).toBeVisible();
		await expect(canvas.getByText(PAYEE_ADDRESS)).toBeVisible();
		await expect(canvas.getByText("tether.to")).toBeVisible();
		await expect(canvas.getByText(USDT)).toBeVisible();
		await expect(canvas.getByText(RECEIPT)).toBeVisible();

		await userEvent.click(canvas.getByRole("button", { name: /sign and send/i }));
		await expect(args.onConfirm).toHaveBeenCalledWith({ targetBlocks: 60 });
	},
};

export const Reissuance: Story = {
	args: {
		data: {
			...LENDING_OFFER,
			speeds: LENDING_OFFER.speeds.map((speed) => ({
				...speed,
				shown: {
					...speed.shown,
					issuances: speed.shown.issuances.map((issuance) => ({
						...issuance,
						kind: "reissue" as const,
						sats: { ...issuance.sats, value: "5000" },
					})),
				},
			})),
		},
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);

		await expect(
			canvas.getByText(/^Input 2 reissues an asset: 5000 .* will get minted\.$/),
		).toBeVisible();
	},
};

export const SpoofedLabel: Story = {
	args: {
		data: {
			...LENDING_OFFER,
			speeds: LENDING_OFFER.speeds.map((speed) => ({
				...speed,
				shown: {
					...speed.shown,
					outputs: speed.shown.outputs.map((row) =>
						row.kind === "address" && row.name !== undefined
							? { ...row, name: { ...row.name, value: "this_account" } }
							: row,
					),
				},
			})),
		},
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);

		await expect(canvas.getByText("Not this account")).toBeVisible();
		await expect(canvas.getByText("dapp: This account")).toBeVisible();
	},
};

export const HandedBackToTheDapp: Story = {
	args: { data: { ...LENDING_OFFER, broadcast: false } },
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);

		await expect(canvas.getByRole("button", { name: /^sign$/i })).toBeVisible();
		await expect(canvas.getByText(/back to the dapp to send/)).toBeVisible();
	},
};

export const Unreadable: StoryObj<typeof ProcessCtUnreadable> = {
	render: () => (
		<ProcessCtUnreadable
			origin="https://app.lending.example"
			network="Liquid Testnet"
			onClose={fn()}
		/>
	),
};
