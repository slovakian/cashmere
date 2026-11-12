import * as React from "react";

import { Button } from "@wagesav3/ui/components/button";
import {
	Card,
	CardFooter,
	CardHeader,
	CardTitle,
} from "@wagesav3/ui/components/card";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@wagesav3/ui/components/tooltip";
import { cn } from "@wagesav3/ui/lib/utils";

const COMING_SOON = "Coming soon... I promise!";

function BrowserCardAction({
	name,
	href,
	disabled,
}: {
	name: string;
	href: string;
	disabled?: boolean;
}) {
	if (disabled) {
		return (
			<Button
				disabled
				variant="outline"
				size="sm"
				className="pointer-events-none w-full"
			>
				Add to {name}
			</Button>
		);
	}

	return (
		<Button
			render={
				<a
					href={href}
					target="_blank"
					rel="noopener noreferrer"
					aria-label={`Add to ${name}`}
				/>
			}
			size="sm"
			className="w-full"
		>
			Add to {name}
		</Button>
	);
}

export function BrowserCard({
	logo,
	name,
	href,
	disabled,
}: {
	logo: React.ReactNode;
	name: string;
	href: string;
	disabled?: boolean;
}) {
	const card = (
		<Card
			size="sm"
			className={cn(
				"w-48",
				disabled && "opacity-50",
				!disabled && "transition-shadow hover:shadow-md"
			)}
		>
			<CardHeader className="justify-items-center text-center">
				<div className="flex items-center justify-center">{logo}</div>
				<CardTitle className="text-sm">{name}</CardTitle>
			</CardHeader>
			<CardFooter>
				<BrowserCardAction name={name} href={href} disabled={disabled} />
			</CardFooter>
		</Card>
	);

	if (disabled) {
		return (
			<Tooltip>
				<TooltipTrigger render={<span className="inline-block" />}>
					{card}
				</TooltipTrigger>
				<TooltipContent>{COMING_SOON}</TooltipContent>
			</Tooltip>
		);
	}

	return card;
}
