import { LinkSquare02Icon, PuzzleIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Link, useRouterState } from "@tanstack/react-router";

import {
	Item,
	ItemActions,
	ItemContent,
	ItemDescription,
	ItemMedia,
	ItemTitle,
} from "@wageslav3/ui/components/item";
import { EncryptedText } from "@wageslav3/ui/components/ui/encrypted-text";
import { cn } from "@wageslav3/ui/lib/utils";

const TERMINAL_CHARSET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_#@$%&*";
const EXTENSION_LABEL = "EXTENSION";

export function ExtensionNavItem() {
	const { location } = useRouterState();
	const isActive =
		location.pathname === "/extension" || location.pathname.startsWith("/extension/");

	return (
		<Item
			render={<Link to="/extension" />}
			size="sm"
			className={cn(
				"group/extension relative isolate flex-nowrap overflow-hidden rounded-sm border px-3 py-2.5 shadow-none transition-all duration-200",
				"border-primary/35 bg-primary/[0.06] [a]:hover:bg-primary/10",
				"hover:border-primary/60 hover:shadow-primary/50 hover:shadow-[0_0_24px_-10px]",
				isActive &&
					"border-primary/70 bg-primary/12 shadow-primary/45 ring-primary/25 shadow-[0_0_20px_-8px] ring-1",
			)}
		>
			<div
				aria-hidden
				className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,color-mix(in_oklch,var(--primary)_14%,transparent)_1px,transparent_1px),linear-gradient(to_bottom,color-mix(in_oklch,var(--primary)_14%,transparent)_1px,transparent_1px)] bg-size-[10px_10px] opacity-70"
			/>
			<div
				aria-hidden
				className="border-primary/20 pointer-events-none absolute inset-1 rounded-[2px] border"
			/>
			<div
				aria-hidden
				className="from-primary/15 via-primary/35 pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r to-transparent"
			/>

			<ItemMedia variant="icon" className="text-primary relative z-10">
				<HugeiconsIcon icon={PuzzleIcon} size={16} strokeWidth={2} />
			</ItemMedia>

			<ItemContent className="relative z-10 min-w-0 gap-0.5">
				<ItemTitle className="text-foreground font-mono text-[0.68rem] tracking-[0.22em] uppercase">
					<span aria-hidden className="text-primary/75">
						[
					</span>
					<span className="relative inline-block align-bottom">
						<span aria-hidden className="invisible">
							{EXTENSION_LABEL}
						</span>
						<span className="absolute inset-0">
							<EncryptedText
								text={EXTENSION_LABEL}
								revealDelayMs={70}
								flipDelayMs={45}
								charset={TERMINAL_CHARSET}
								className="tracking-[0.22em]"
								encryptedClassName="text-foreground/55"
								revealedClassName="text-foreground"
							/>
						</span>
					</span>
					<span aria-hidden className="text-primary/75">
						]
					</span>
				</ItemTitle>
				<ItemDescription className="text-muted-foreground [&>a:hover]:text-foreground line-clamp-1 font-mono text-[0.62rem] tracking-[0.14em] uppercase">
					$ install → browser
				</ItemDescription>
			</ItemContent>

			<ItemActions className="relative z-10">
				<HugeiconsIcon
					icon={LinkSquare02Icon}
					size={14}
					className="text-primary/45 group-hover/extension:text-primary transition-transform duration-200 group-hover/extension:translate-x-0.5 group-hover/extension:-translate-y-0.5"
				/>
			</ItemActions>
		</Item>
	);
}
