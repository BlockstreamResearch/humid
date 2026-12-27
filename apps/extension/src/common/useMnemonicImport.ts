import {
	type ChangeEvent,
	type ClipboardEvent,
	useCallback,
	useMemo,
	useRef,
	useState,
} from "react";

import { keyManagerSecretMaterial, MNEMONIC_WORD_COUNT } from "@/core/key-manager/secret-material";

function createEmptyWords(): string[] {
	return Array.from({ length: MNEMONIC_WORD_COUNT }, () => "");
}

export function useMnemonicImport(initial: string) {
	const [words, setWords] = useState<string[]>(() =>
		initial ? keyManagerSecretMaterial.splitMnemonicWords(initial) : createEmptyWords(),
	);
	const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

	const fillWords = useCallback((text: string, startIndex: number) => {
		const pastedWords = keyManagerSecretMaterial.splitMnemonicWords(text);

		if (pastedWords.length === 0) return;

		const fillCount = Math.min(pastedWords.length, MNEMONIC_WORD_COUNT - startIndex);

		setWords((current) => {
			const next = [...current];

			for (let offset = 0; offset < fillCount; offset += 1) {
				next[startIndex + offset] = pastedWords[offset];
			}

			return next;
		});

		const focusTarget = Math.min(startIndex + fillCount, MNEMONIC_WORD_COUNT - 1);
		requestAnimationFrame(() => inputRefs.current[focusTarget]?.focus());
	}, []);

	const getInputProps = useCallback(
		(index: number) => ({
			ref: (element: HTMLInputElement | null) => {
				inputRefs.current[index] = element;
			},
			value: words[index] ?? "",
			onChange: (event: ChangeEvent<HTMLInputElement>) => {
				const value = event.target.value;

				if (/\s/.test(value)) {
					fillWords(value, index);
					return;
				}

				setWords((current) =>
					current.map((word, wordIndex) => (wordIndex === index ? value : word)),
				);
			},
			onPaste: (event: ClipboardEvent<HTMLInputElement>) => {
				event.preventDefault();
				fillWords(event.clipboardData.getData("text"), index);
			},
		}),
		[words, fillWords],
	);

	const clear = useCallback(() => {
		setWords(createEmptyWords());
		requestAnimationFrame(() => inputRefs.current[0]?.focus());
	}, []);

	const mnemonic = useMemo(
		() => keyManagerSecretMaterial.normalizeMnemonic(words.join(" ")),
		[words],
	);
	const isEmpty = words.every((word) => word.trim().length === 0);
	const isComplete = words.every((word) => word.trim().length > 0);
	const isValid = isComplete && keyManagerSecretMaterial.isValidMnemonic(mnemonic);

	return {
		clear,
		getInputProps,
		isComplete,
		isEmpty,
		isValid,
		mnemonic,
		words,
	};
}
