import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, concatBytes, hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";

const TAG = sha256(utf8ToBytes("LiquidWalletRPC/account"));

export function scopedAccountIdentifier(accountIdentifier: string, origin: string): string {
	const split = accountIdentifier.lastIndexOf(":");
	const dwid = hexToBytes(accountIdentifier.slice(split + 1).replaceAll("-", ""));
	const scoped = bytesToHex(
		sha256(concatBytes(TAG, TAG, dwid, utf8ToBytes(origin))).subarray(0, 16),
	);

	return `${accountIdentifier.slice(0, split)}:${scoped.match(/.{4}/gu)!.join("-")}`;
}
