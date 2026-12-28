import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, within } from "storybook/test";

import {
	IDENTITY_SHARED_KEY_CONFIRMATION_KIND,
	IdentitySharedKeyConfirmation,
} from "./IdentitySharedKeyConfirmation";

const THEIR_PUBLIC_KEY =
	"04c95ff5052c66d17ecbf08eafe00aade2071830b0bafc8e87b3debffbfa1b733272900303e6688e025f9744e6c6e6961c5861138cc4e909eeedd84c84311b5ca1";

const meta = {
	title: "Dapp/IdentitySharedKeyConfirmation",
	component: IdentitySharedKeyConfirmation,
	args: {
		data: {
			identity: "https://lending@app.lending.example/chat",
			index: 0,
			kdfInfo: "4c656e64696e67206368617420656e6372797074696f6e207631",
			kdfInfoFingerprint: "965ad4befdbc2684",
			kdfInfoText: "Lending chat encryption v1",
			kdfSalt: "000102030405060708090a0b0c0d0e0f",
			kind: IDENTITY_SHARED_KEY_CONFIRMATION_KIND,
			network: "Liquid Testnet",
			theirPublicKey: THEIR_PUBLIC_KEY,
			theirPublicKeyFingerprint: "1de8638e3372e720",
		},
		origin: "https://app.lending.example",
		onConfirm: fn(),
		onReject: fn(),
	},
} satisfies Meta<typeof IdentitySharedKeyConfirmation>;

export default meta;

type Story = StoryObj<typeof meta>;

export const ReadablePurpose: Story = {
	play: async ({ args, canvasElement }) => {
		const canvas = within(canvasElement);

		await expect(canvas.getByText("Key 0 for this dapp · /chat")).toBeVisible();
		await expect(canvas.getByText(args.data.identity)).toBeVisible();
		await expect(canvas.getByText("1de8 638e 3372 e720")).toBeVisible();
		await expect(canvas.getByText("Lending chat encryption v1")).toBeVisible();
		await expect(canvas.getByText(args.data.theirPublicKey)).toBeVisible();
		await expect(canvas.getByText("HKDF-SHA256")).toBeVisible();
	},
};

export const UnreadablePurposeNoSalt: Story = {
	args: {
		data: {
			identity: "https://app.lending.example",
			index: 3,
			kdfInfo: "c39a7f00219a7f00219a7f00219a7f00219a7f00219a7f0021",
			kdfInfoFingerprint: "8989f643724d20c1",
			kdfSalt: "",
			kind: IDENTITY_SHARED_KEY_CONFIRMATION_KIND,
			network: "Liquid Testnet",
			theirPublicKey: THEIR_PUBLIC_KEY,
			theirPublicKeyFingerprint: "1de8638e3372e720",
		},
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);

		await expect(canvas.getByText("Key 3 for this dapp")).toBeVisible();
		await expect(canvas.getByText("8989 f643 724d 20c1")).toBeVisible();
		await expect(canvas.getByText("None")).toBeVisible();
	},
};
