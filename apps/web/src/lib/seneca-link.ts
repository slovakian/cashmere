import { buttonVariants } from "@wagesav3/ui/components/button";
import { cn } from "@wagesav3/ui/lib/utils";

/** In-content link CTA: dashed underline by default; solid on hover (shadcn link). */
export const senecaLinkClass = cn(
	buttonVariants({ variant: "link" }),
	"h-auto p-0 text-sm underline decoration-dashed underline-offset-4 hover:decoration-solid"
);
