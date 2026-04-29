import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@wageslav3/ui/components/card";
import { Checkbox } from "@wageslav3/ui/components/checkbox";
import { useCallback, useEffect, useState } from "react";

import { extensionSettings } from "~/lib/settings";

export default function App() {
	const [ready, setReady] = useState(false);
	const [enabled, setEnabled] = useState(true);

	useEffect(() => {
		void extensionSettings.getValue().then((s) => {
			setEnabled(s.enabled);
			setReady(true);
		});
	}, []);

	const persist = useCallback(async (next: { enabled?: boolean }) => {
		const current = await extensionSettings.getValue();
		await extensionSettings.setValue({
			enabled: next.enabled ?? current.enabled,
		});
	}, []);

	const onEnabledChange = (checked: boolean) => {
		setEnabled(checked);
		void persist({ enabled: checked });
	};

	return (
		<Card className="w-72 border-0 shadow-none">
			<CardHeader>
				<CardTitle>WageSlav3</CardTitle>
				<CardDescription>
					Show how long items take to afford at{" "}
					<code className="rounded-sm bg-muted px-1 py-px text-[0.6875rem]">$20/hr</code> next to USD prices
					(e.g. <code className="rounded-sm bg-muted px-1 py-px text-[0.6875rem]">$20 (1h)</code>).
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

				<p className="text-muted-foreground font-normal">{v1Disclaimer}</p>
			</CardContent>
		</Card>
	);
}

const v1Disclaimer = "Floored minutes at the hardcoded hourly rate.";
