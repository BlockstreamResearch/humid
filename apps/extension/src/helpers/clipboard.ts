import { useEffect, useRef, useState } from "react";

const COPIED_MS = 1500;

export function useCopyToClipboard() {
	const [copied, setCopied] = useState(false);
	const copiedTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

	useEffect(() => () => clearTimeout(copiedTimer.current), []);

	const copy = async (text: string): Promise<boolean> => {
		try {
			await navigator.clipboard.writeText(text);
		} catch {
			return false;
		}

		setCopied(true);
		clearTimeout(copiedTimer.current);
		copiedTimer.current = setTimeout(() => setCopied(false), COPIED_MS);

		return true;
	};

	return { copied, copy };
}
