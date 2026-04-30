import * as React from "react";
import { createFileRoute } from "@tanstack/react-router";

import { Button } from "@wageslav3/ui/components/button";
import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "@wageslav3/ui/components/tooltip";

export const Route = createFileRoute("/extension/")({
	component: ExtensionHomepage,
});

const COMING_SOON = "Coming soon... I promise!";

function ChromeLogo({ size = 48 }: { size?: number }) {
	return (
		<svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-label="Chrome">
			<circle cx="24" cy="24" r="20" fill="#4285F4" />
			<path d="M24 4a20 20 0 0 1 17.32 10H24a10 10 0 0 0-8.66 5L10.68 10A20 20 0 0 1 24 4z" fill="#EA4335" />
			<path d="M44 24a20 20 0 0 1-10 17.32l-6.5-11.26A10 10 0 0 0 34 24z" fill="#FBBC05" />
			<path d="M24 44a20 20 0 0 1-17.32-10L18.18 22.74A10 10 0 0 0 24 34z" fill="#34A853" />
			<circle cx="24" cy="24" r="10" fill="white" />
			<circle cx="24" cy="24" r="7" fill="#4285F4" />
		</svg>
	);
}

function FirefoxLogo({ size = 48 }: { size?: number }) {
	return (
		<svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-label="Firefox">
			<circle cx="24" cy="24" r="20" fill="#FF9500" />
			<circle cx="24" cy="24" r="13" fill="#FF6B00" />
			<path
				d="M24 11c-7.18 0-13 5.82-13 13 0 5.16 3.01 9.64 7.4 11.76C17.25 33.8 16 31.05 16 28c0-4.42 3.58-8 8-8 1.1 0 2.15.22 3.1.62C28.44 18.7 30 16.52 30 14c0-.97-.22-1.88-.6-2.7A12.93 12.93 0 0 0 24 11z"
				fill="#FF4400"
			/>
			<circle cx="24" cy="24" r="6" fill="#FFD700" />
		</svg>
	);
}

function SafariLogo({ size = 48 }: { size?: number }) {
	return (
		<svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-label="Safari">
			<circle cx="24" cy="24" r="20" fill="white" stroke="#E5E7EB" strokeWidth="1" />
			<circle cx="24" cy="24" r="19" fill="url(#safari-grad)" />
			<defs>
				<linearGradient id="safari-grad" x1="24" y1="5" x2="24" y2="43" gradientUnits="userSpaceOnUse">
					<stop stopColor="#1DA1F2" />
					<stop offset="1" stopColor="#0070C0" />
				</linearGradient>
			</defs>
			{/* Compass ticks */}
			{[0, 90, 180, 270].map((angle) => (
				<line
					key={angle}
					x1="24"
					y1="7"
					x2="24"
					y2="11"
					stroke="white"
					strokeWidth="1.5"
					strokeLinecap="round"
					transform={`rotate(${angle} 24 24)`}
				/>
			))}
			{/* Compass needle */}
			<polygon points="24,14 22,26 24,24 26,26" fill="#FF3B30" />
			<polygon points="24,34 22,22 24,24 26,22" fill="white" />
			<circle cx="24" cy="24" r="1.5" fill="white" />
		</svg>
	);
}

function BrowserCard({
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
		<div
			className={[
				"border-border bg-card flex w-48 flex-col items-center gap-4 rounded-xl border p-8 transition-shadow",
				disabled ? "opacity-50" : "hover:shadow-md",
			].join(" ")}
		>
			{logo}
			<span className="text-sm font-medium">{name}</span>
			{disabled ? (
				<Button disabled variant="outline" size="sm" className="pointer-events-none">
					Add to {name}
				</Button>
			) : (
				<Button
					render={<a href={href} target="_blank" rel="noopener noreferrer" />}
					size="sm"
				>
					Add to {name}
				</Button>
			)}
		</div>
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

function ExtensionHomepage() {
	return (
		<TooltipProvider>
			<div className="flex flex-1 flex-col items-center justify-center gap-14 px-4 py-20">
				<div className="flex flex-col items-center gap-3 text-center">
					<h1 className="text-4xl font-bold tracking-tight">WageSlav3</h1>
					<p className="text-muted-foreground max-w-xs text-base leading-relaxed">
						Convert any price to your work time — right in your browser.
					</p>
				</div>

				<div className="flex flex-wrap justify-center gap-4">
					<BrowserCard logo={<ChromeLogo />} name="Chrome" href="#" />
					<BrowserCard logo={<FirefoxLogo />} name="Firefox" href="#" disabled />
					<BrowserCard logo={<SafariLogo />} name="Safari" href="#" disabled />
				</div>
			</div>
		</TooltipProvider>
	);
}
