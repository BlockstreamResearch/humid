import { EraserIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { useMnemonicImport } from "@/common/useMnemonicImport";
import { UiButton } from "@/ui/UiButton/base";

import { useAuthCreateContext } from "../../../index";
import { MnemonicInputGrid } from "./MnemonicGrid";

export function ImportSeedTab({ onComplete }: { onComplete: (mnemonic: string) => void }) {
	const { clear, getInputProps, isComplete, isEmpty, isValid, mnemonic, words } = useMnemonicImport(
		useAuthCreateContext().importedSeed,
	);

	return (
		<div className="flex flex-col gap-4">
			<p className="text-muted-foreground text-center text-sm leading-6">
				Enter or paste the 12-word recovery phrase.
			</p>

			<MnemonicInputGrid words={words} getInputProps={getInputProps} />

			<div className="flex items-center justify-center gap-3">
				<UiButton type="button" variant="ghost" size="sm" disabled={isEmpty} onClick={clear}>
					<HugeiconsIcon icon={EraserIcon} />
					Clear
				</UiButton>
			</div>

			{isComplete && !isValid && (
				<p className="text-destructive text-center text-sm">This recovery phrase is invalid.</p>
			)}

			<UiButton type="button" size="lg" disabled={!isValid} onClick={() => onComplete(mnemonic)}>
				Continue
			</UiButton>
		</div>
	);
}
