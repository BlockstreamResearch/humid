import { Loading03Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { cn } from "@/theme/utils.ts";

function Spinner({
	className,
	...props
}: Omit<React.ComponentProps<typeof HugeiconsIcon>, "icon">) {
	return (
		<output aria-label="Loading" className="inline-flex">
			<HugeiconsIcon
				icon={Loading03Icon}
				aria-hidden="true"
				className={cn("size-4 animate-spin", className)}
				{...props}
			/>
		</output>
	);
}

export { Spinner as UiSpinner };
