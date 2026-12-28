import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, within } from "storybook/test";

import {
	IDENTITY_PUBLIC_KEY_CONFIRMATION_KIND,
	IdentityPublicKeyConfirmation,
} from "./IdentityPublicKeyConfirmation";

const meta = {
	title: "Dapp/IdentityPublicKeyConfirmation",
	component: IdentityPublicKeyConfirmation,
	args: {
		data: {
			identity: "https://lending@app.lending.example/login",
			index: 0,
			kind: IDENTITY_PUBLIC_KEY_CONFIRMATION_KIND,
			network: "Liquid Testnet",
		},
		origin: "https://app.lending.example",
		onConfirm: fn(),
		onReject: fn(),
	},
} satisfies Meta<typeof IdentityPublicKeyConfirmation>;

export default meta;

type Story = StoryObj<typeof meta>;

export const NamedIdentity: Story = {
	play: async ({ args, canvasElement }) => {
		const canvas = within(canvasElement);

		await expect(canvas.getByText("lending")).toBeVisible();
		await expect(canvas.getByText("Key 0 for this dapp · /login")).toBeVisible();
		await expect(canvas.getByText(args.data.identity)).toBeVisible();
		await expect(canvas.getByRole("button", { name: "Share" })).toBeVisible();
	},
};

export const SiteIdentity: Story = {
	args: {
		data: {
			identity: "https://app.lending.example",
			index: 2,
			kind: IDENTITY_PUBLIC_KEY_CONFIRMATION_KIND,
			network: "Liquid Testnet",
		},
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);

		await expect(canvas.getByText("Identity for this dapp")).toBeVisible();
		await expect(canvas.getByText("Key 2 for this dapp")).toBeVisible();
	},
};
