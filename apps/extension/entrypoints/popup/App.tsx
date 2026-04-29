import { Button } from "@wageslav3/ui/components/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@wageslav3/ui/components/card";
import { Checkbox } from "@wageslav3/ui/components/checkbox";
import { useCallback, useEffect, useState } from "react";

import type { AnnotationMode } from "~/lib/settings";
import { extensionSettings } from "~/lib/settings";

export default function App() {
	const [ready, setReady] = useState(false);
	const [enabled, setEnabled] = useState(true);
	const [mode, setMode] = useState<AnnotationMode>("append");
	const [replaceCurrencyPrefix, setReplaceCurrencyPrefix] = useState(true);

	useEffect(() => {
		void extensionSettings.getValue().then((s) => {
			setEnabled(s.enabled);
			setMode(s.mode);
			setReplaceCurrencyPrefix(s.replaceCurrencyPrefix ?? true);
			setReady(true);
		});
	}, []);

	const persist = useCallback(
		async (next: { enabled?: boolean; mode?: AnnotationMode; replaceCurrencyPrefix?: boolean }) => {
			const current = await extensionSettings.getValue();
			await extensionSettings.setValue({
				...current,
				...(next.enabled != null ? { enabled: next.enabled } : {}),
				...(next.mode != null ? { mode: next.mode } : {}),
				...(next.replaceCurrencyPrefix != null ? { replaceCurrencyPrefix: next.replaceCurrencyPrefix } : {}),
			});
		},
		[],
	);

	const onEnabledChange = (checked: boolean) => {
		setEnabled(checked);
		void persist({ enabled: checked });
	};

	const onModeAppend = () => {
		setMode("append");
		void persist({ mode: "append" });
	};

	const onModeReplace = () => {
		setMode("replace");
		void persist({ mode: "replace" });
	};

	const onReplaceCurrencyPrefixChange = (checked: boolean) => {
		setReplaceCurrencyPrefix(checked);
		void persist({ replaceCurrencyPrefix: checked });
	};

	return (
		<Card className="w-72 border-0 shadow-none">
			<CardHeader>
				<CardTitle>WageSlav3</CardTitle>
				<CardDescription>
					Show how long items take to afford at{" "}
					<code className="rounded-sm bg-muted px-1 py-px text-[0.6875rem]">$20/hr</code> near USD prices.
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-col gap-4">
				<label className="flex cursor-pointer items-start gap-2">
					<Checkbox
						checked={enabled}
						disabled={!ready}
						onCheckedChange={(v: boolean | "mixed") => onEnabledChange(v === true)}
					/>
					<span className="flex flex-col gap-0.5">
						<span className="text-xs leading-none font-medium">Enable Life Cost</span>
						<span className="text-muted-foreground text-xs">
							Turn off to show normal prices until you enable again.
						</span>
					</span>
				</label>

				<div className="flex flex-col gap-2">
					<span className="text-xs leading-none font-medium">Display</span>
					<div className="flex gap-2">
						<Button
							disabled={!ready}
							onClick={onModeAppend}
							size="sm"
							type="button"
							variant={mode === "append" ? "default" : "outline"}
						>
							Append
						</Button>
						<Button
							disabled={!ready}
							onClick={onModeReplace}
							size="sm"
							type="button"
							variant={mode === "replace" ? "default" : "outline"}
						>
							Replace
						</Button>
					</div>
					<p className="text-muted-foreground text-xs leading-snug">
						<strong className="text-foreground font-medium">Append</strong> keeps the dollar amount and adds
						work time, e.g.{" "}
						<code className="rounded-sm bg-muted px-1 py-px text-[0.6875rem]">$20 (1h)</code>.{" "}
						<strong className="text-foreground font-medium">Replace</strong> substitutes work time for the
						price. Use the checkbox below for{" "}
						<code className="rounded-sm bg-muted px-1 py-px text-[0.6875rem]">$1h</code>
						versus <code className="rounded-sm bg-muted px-1 py-px text-[0.6875rem]">1h</code>.
					</p>
				</div>

				<label
					className={`flex cursor-pointer items-start gap-2 ${mode === "replace" ? "" : "opacity-50"}`}
				>
					<Checkbox
						checked={replaceCurrencyPrefix}
						disabled={!ready || mode !== "replace"}
						onCheckedChange={(v: boolean | "mixed") => onReplaceCurrencyPrefixChange(v === true)}
					/>
					<span className="flex flex-col gap-0.5">
						<span className="text-xs leading-none font-medium">$ before time in replace mode</span>
						<span className="text-muted-foreground text-xs">
							Shows <code className="rounded-sm bg-muted px-1 py-px text-[0.6875rem]">$1h</code> instead of{" "}
							<code className="rounded-sm bg-muted px-1 py-px text-[0.6875rem]">1h</code>. Only applies when
							display is Replace.
						</span>
					</span>
				</label>

				<p className="text-muted-foreground font-normal">{v1Disclaimer}</p>
			</CardContent>
		</Card>
	);
}

const v1Disclaimer = "Floored minutes at the hardcoded hourly rate.";
