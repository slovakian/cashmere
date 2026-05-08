import { Link } from "@tanstack/react-router";

import { formatAmount } from "@wageslav3/ppp";
import {
	Item,
	ItemContent,
	ItemDescription,
	ItemMedia,
	ItemTitle,
} from "@wageslav3/ui/components/item";
import { ChromeLogo } from "~/routes/extension/-components/browser-logos";

import { useTimer } from "./timer-context";

export function RightSidebarContent() {
	const { comparisons } = useTimer();

	return (
		<div className="flex flex-1 flex-col gap-6">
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

			<Item variant="muted" size="sm" className="mt-auto w-full" render={<Link to="/extension" />}>
				<ItemMedia variant="icon">
					<ChromeLogo size={20} />
				</ItemMedia>
				<ItemContent>
					<ItemTitle>Get the extension</ItemTitle>
					<ItemDescription>See prices in hours, not just dollars.</ItemDescription>
				</ItemContent>
			</Item>
		</div>
	);
}
