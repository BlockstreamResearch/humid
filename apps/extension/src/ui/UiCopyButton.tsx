import { CheckmarkCircle02Icon, Copy01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type { ReactNode } from "react";

import { useCopyToClipboard } from "@/helpers/clipboard";

type UiCopyButtonProps = {
	value: string;
	label?: string;
	className?: string;
	children?: ReactNode | ((copied: boolean) => ReactNode);
};

export function UiCopyButton({ value, label = "Copy", className, children }: UiCopyButtonProps) {
	const { copied, copy } = useCopyToClipboard();

	return (
		<button className={className} onClick={() => void copy(value)} type="button">
			{typeof children === "function"
				? children(copied)
				: (children ?? (
						<>
							<HugeiconsIcon icon={copied ? CheckmarkCircle02Icon : Copy01Icon} size={18} />
							{copied ? "Copied" : label}
						</>
					))}
		</button>
	);
}
