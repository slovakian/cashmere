import { Link } from "@tanstack/react-router";
import { Share2Icon } from "lucide-react";

import { formatAmount } from "@wageslav3/ppp";
import {
	Item,
	ItemContent,
	ItemDescription,
	ItemMedia,
	ItemTitle,
} from "@wageslav3/ui/components/item";

import { useTimer } from "./timer-context";

export function RightSidebarContent() {
	const { comparisons } = useTimer();

	return (
		<div className="flex flex-col gap-6">
			<div className="flex flex-col gap-2">
				<p className="text-muted-foreground font-mono text-xs tracking-widest uppercase">
					ppp equivalents
				</p>
				{comparisons.length > 0 ? (
					<ul className="flex flex-col gap-2">
						{comparisons.map((c) => (
							<li
								key={c.toCountry.code}
								className="border-border flex items-baseline justify-between border-b pb-2 last:border-0"
							>
								<span className="font-mono text-xs tracking-wider uppercase">
									{c.toCountry.name}
								</span>
								<span className="font-mono text-lg tracking-tight">
									{formatAmount(c.toAmount, c.toCountry)}
								</span>
							</li>
						))}
					</ul>
				) : (
					<p className="text-muted-foreground text-sm">Start the timer to see conversions.</p>
				)}
			</div>

			<Item variant="outline" size="sm" asChild>
				<Link to="/extension">
					<ItemMedia>
						<Share2Icon className="size-5" />
					</ItemMedia>
					<ItemContent>
						<ItemTitle>Browser Extension</ItemTitle>
						<ItemDescription>
							Translate online prices into work time. Install for Chrome.
						</ItemDescription>
					</ItemContent>
				</Link>
			</Item>
		</div>
	);
}
