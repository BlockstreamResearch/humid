import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";

export function fingerprintOf(hex: string): string {
	return bytesToHex(sha256(hexToBytes(hex))).slice(0, 16);
}

export function readableText(hex: string): string | undefined {
	try {
		const text = new TextDecoder("utf-8", { fatal: true }).decode(hexToBytes(hex));
		for (const character of text) {
			const code = character.charCodeAt(0);
			if ((code < 32 && code !== 9 && code !== 10 && code !== 13) || code === 127) return undefined;
		}
		return text;
	} catch {
		return undefined;
	}
}
