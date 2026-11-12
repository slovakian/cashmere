import { useThrottledValue } from "@tanstack/react-pacer";
import { createFileRoute } from "@tanstack/react-router";
import { useAtomValue } from "jotai";
import * as React from "react";

import { Badge } from "@wagesav3/ui/components/badge";
import {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from "@wagesav3/ui/components/card";
import {
	Field,
	FieldDescription,
	FieldLabel,
} from "@wagesav3/ui/components/field";
import { Slider } from "@wagesav3/ui/components/slider";
import { TooltipProvider } from "@wagesav3/ui/components/tooltip";

import { BrowserCard } from "./-components/browser-card";
import { ChromeLogo, FirefoxLogo } from "./-components/browser-logos";
import { SafariLogo } from "./-components/safari-logo";
import { WageSav3Wordmark } from "./-components/wagesav3-wordmark";
import { useIntroAnimation } from "./-hooks/use-intro-animation";
import { MAX_WAGE, MIN_WAGE, hourlyWageAtom } from "./-store/wage-atom";

export const Route = createFileRoute("/extension/")({
	component: ExtensionHomepage,
});

const MINUTES_PER_HOUR = 60;
const NO_TIME = 0;
const MIN_VISIBLE_MINUTES = 1;

const PRODUCT_EXAMPLES = [
	{
		name: "Iced coffee",
		price: 6,
		description: "A quick little treat.",
	},
	{
		name: "Noise-canceling headphones",
		price: 149,
		description: "A medium-sized cart decision.",
	},
	{
		name: "MacBook Pro",
		price: 2499,
		description: "A purchase worth slowing down for.",
	},
] as const;

const priceFormatter = new Intl.NumberFormat("en-US", {
	style: "currency",
	currency: "USD",
	maximumFractionDigits: 0,
});

function formatWorkTime(price: number, hourlyWage: number) {
	const totalMinutes = Math.max(
		MIN_VISIBLE_MINUTES,
		Math.ceil((price / hourlyWage) * MINUTES_PER_HOUR)
	);

	const hours = Math.floor(totalMinutes / MINUTES_PER_HOUR);
	const minutes = totalMinutes % MINUTES_PER_HOUR;

	if (hours === NO_TIME) {
		return `${minutes} min`;
	}

	if (minutes === NO_TIME) {
		return `${hours} hr`;
	}

	return `${hours} hr ${minutes} min`;
}

function getWorkTimeCn(price: number, hourlyWage: number): string {
	const hours = price / hourlyWage;

	if (hours < 0.5) {
		return "text-emerald-600 dark:text-emerald-400 font-semibold";
	}

	if (hours < 2) {
		return "text-amber-600 dark:text-amber-400 font-semibold";
	}

	if (hours < 8) {
		return "text-orange-600 dark:text-orange-400 font-semibold";
	}

	return "text-rose-600 dark:text-rose-400 font-semibold";
}

function ExtensionHomepage() {
	const wageId = React.useId();

	// Jotai atom is written by the animation hook. Plain useState drives the
	// Controlled slider so the thumb round-trips through synchronous React state
	// (useSyncExternalStore has different flushing semantics that snap the thumb back).
	const animatedWage = useAtomValue(hourlyWageAtom);
	const [sliderWage, setSliderWage] = React.useState<number | null>(null);
	const wage = sliderWage ?? animatedWage;

	useIntroAnimation();

	const [displayWage] = useThrottledValue(wage, {
		wait: 120,
		leading: true,
		trailing: true,
	});

	return (
		<TooltipProvider>
			<div className="bg-background min-h-svh">
				<div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-10 px-4 py-6 sm:py-8">
					<header className="flex items-center">
						<WageSav3Wordmark className="text-xl" />
					</header>

					<div className="flex flex-col gap-12">
						<section className="grid items-center gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(28rem,1.1fr)]">
							<div className="flex max-w-xl flex-col gap-5">
								<p className="text-muted-foreground font-mono text-xs tracking-[0.24em] uppercase">
									browser extension
								</p>
								<div className="flex flex-col gap-3">
									<h1 className="font-heading text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
										See prices in hours, not just dollars.
									</h1>
									<p className="text-muted-foreground text-base leading-relaxed">
										Set your hourly wage once. WageSav3 shows how much work a
										price costs right beside the price on the page.
									</p>
								</div>
								<Field>
									<div className="flex items-center justify-between gap-3">
										<FieldLabel htmlFor={wageId}>Hourly wage</FieldLabel>
										<Badge variant="secondary">
											{priceFormatter.format(wage)} / hr
										</Badge>
									</div>
									<Slider
										id={wageId}
										min={MIN_WAGE}
										max={MAX_WAGE}
										step={1}
										value={[wage]}
										onValueChange={(value) => {
											const raw = Array.isArray(value) ? value[0] : value;

											if (typeof raw === "number" && !Number.isNaN(raw)) {
												setSliderWage(raw);
											}
										}}
									/>
									<FieldDescription>
										Drag the slider to see the examples change.
									</FieldDescription>
								</Field>
							</div>

							<Card className="overflow-hidden">
								<CardContent className="grid gap-3 pt-4">
									{PRODUCT_EXAMPLES.map((product) => (
										<Card key={product.name} size="sm" className="bg-muted/30">
											<CardHeader>
												<div className="flex flex-wrap items-start justify-between gap-3">
													<div className="flex flex-col gap-1">
														<CardTitle className="text-base">
															{product.name}
														</CardTitle>
														<CardDescription>
															{product.description}
														</CardDescription>
													</div>
													<p className="font-mono text-sm font-semibold">
														{priceFormatter.format(product.price)}{" "}
														<span
															className={getWorkTimeCn(
																product.price,
																displayWage
															)}
														>
															({formatWorkTime(product.price, displayWage)})
														</span>
													</p>
												</div>
											</CardHeader>
										</Card>
									))}
								</CardContent>
								<CardFooter>
									<p className="text-muted-foreground text-sm">
										Small purchases stay small. Big ones become much easier to
										feel.
									</p>
								</CardFooter>
							</Card>
						</section>

						<section className="flex flex-col items-center gap-4 text-center">
							<div className="flex max-w-xl flex-col items-center gap-2">
								<p className="font-mono text-sm font-medium tracking-[0.2em] uppercase">
									choose your browser
								</p>
								<p className="text-muted-foreground text-sm">
									Start with Chrome today. More browsers are on the way.
								</p>
							</div>

							<div className="flex flex-wrap justify-center gap-4">
								<BrowserCard
									logo={<ChromeLogo />}
									name="Chrome"
									href="https://chromewebstore.google.com/detail/wageslav3/anhkcmapjhiiofpcgglfljphdgppilof"
								/>
								<BrowserCard
									logo={<FirefoxLogo />}
									name="Firefox"
									href="#"
									disabled
								/>
								<BrowserCard
									logo={<SafariLogo />}
									name="Safari"
									href="#"
									disabled
								/>
							</div>
						</section>
					</div>
				</div>
			</div>
		</TooltipProvider>
	);
}
