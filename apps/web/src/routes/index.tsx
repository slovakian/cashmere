import { createFileRoute } from "@tanstack/react-router";
import { ChevronDownIcon } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";

import { Button } from "@wageslav3/ui/components/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from "@wageslav3/ui/components/card";
import { Checkbox } from "@wageslav3/ui/components/checkbox";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@wageslav3/ui/components/dropdown-menu";
import { Input } from "@wageslav3/ui/components/input";
import { Label } from "@wageslav3/ui/components/label";
import { Skeleton } from "@wageslav3/ui/components/skeleton";

export const Route = createFileRoute("/")({
	component: HomeComponent,
});

/** Figlet "standard" — app name for the hero */
const ASCII_TITLE = `
 __        __               ____  _             _____ 
 \\ \\      / /_ _  __ _  ___/ ___|| | __ ___   _|___ / 
  \\ \\ /\\ / / _\` |/ _\` |/ _ \\___ \\| |/ _\` \\ \\ / / |_ \\ 
   \\ V  V / (_| | (_| |  __/___) | | (_| |\\ V / ___) |
    \\_/\\_/ \\__,_|\\__, |\\___|____/|_|\\__,_| \\_/ |____/ 
                 |___/                                
`
	.replace(/^\n/, "")
	.trimEnd();

function HomeComponent() {
	const emailId = useId();
	const notesId = useId();
	const rememberId = useId();
	const [remember, setRemember] = useState(false);

	return (
		<div className="container mx-auto max-w-3xl px-4 py-8">
			<pre className="text-primary border-border bg-card/40 mb-10 overflow-x-auto border p-4 font-mono text-[0.55rem] leading-tight sm:text-[0.65rem] md:text-xs">
				{ASCII_TITLE}
			</pre>

			<div className="flex flex-col gap-6">
				<Card>
					<CardHeader>
						<CardTitle>Buttons</CardTitle>
						<CardDescription>Variants and sizes from the shared UI package.</CardDescription>
					</CardHeader>
					<CardContent>
						<div className="flex flex-wrap gap-2">
							<Button>Default</Button>
							<Button variant="secondary">Secondary</Button>
							<Button variant="outline">Outline</Button>
							<Button variant="ghost">Ghost</Button>
							<Button variant="destructive">Destructive</Button>
							<Button variant="link">Link</Button>
						</div>
						<div className="mt-4 flex flex-wrap items-center gap-2">
							<Button size="xs">XS</Button>
							<Button size="sm">Small</Button>
							<Button size="default">Default</Button>
							<Button size="lg">Large</Button>
							<Button size="icon" variant="outline" aria-label="Icon button">
								<ChevronDownIcon />
							</Button>
						</div>
					</CardContent>
					<CardFooter className="justify-start border-t-0 pt-0">
						<Button
							type="button"
							onClick={() => {
								toast.message("Toast from WageSlav3", {
									description: "Sonner is wired up via the root layout.",
								});
							}}
						>
							Trigger toast
						</Button>
					</CardFooter>
				</Card>

				<Card>
					<CardHeader>
						<CardTitle>Inputs</CardTitle>
						<CardDescription>Labels and text fields.</CardDescription>
					</CardHeader>
					<CardContent className="flex flex-col gap-4">
						<div className="flex flex-col gap-2">
							<Label htmlFor={emailId}>Email</Label>
							<Input
								id={emailId}
								type="email"
								name="email"
								placeholder="you@example.com"
								autoComplete="off"
							/>
						</div>
						<div className="flex flex-col gap-2">
							<Label htmlFor={notesId}>Notes</Label>
							<Input id={notesId} name="notes" placeholder="Optional notes…" />
						</div>
					</CardContent>
				</Card>

				<Card>
					<CardHeader>
						<CardTitle>Checkbox</CardTitle>
						<CardDescription>Base UI checkbox with Lucide indicator.</CardDescription>
					</CardHeader>
					<CardContent>
						<div className="flex items-center gap-2">
							<Checkbox
								id={rememberId}
								checked={remember}
								onCheckedChange={(state) => {
									setRemember(state === true);
								}}
							/>
							<Label htmlFor={rememberId} className="font-normal">
								Remember this device
							</Label>
						</div>
					</CardContent>
				</Card>

				<Card>
					<CardHeader>
						<CardTitle>Dropdown menu</CardTitle>
						<CardDescription>Grouped items with label and separator.</CardDescription>
					</CardHeader>
					<CardContent>
						<DropdownMenu>
							<DropdownMenuTrigger render={<Button variant="outline" />}>
								Open menu
								<ChevronDownIcon data-icon="inline-end" />
							</DropdownMenuTrigger>
							<DropdownMenuContent className="bg-card">
								<DropdownMenuGroup>
									<DropdownMenuLabel>Demo</DropdownMenuLabel>
									<DropdownMenuSeparator />
									<DropdownMenuItem onClick={() => toast.success("Item one")}>
										Item one
									</DropdownMenuItem>
									<DropdownMenuItem onClick={() => toast.success("Item two")}>
										Item two
									</DropdownMenuItem>
								</DropdownMenuGroup>
							</DropdownMenuContent>
						</DropdownMenu>
					</CardContent>
				</Card>

				<Card>
					<CardHeader>
						<CardTitle>Skeleton</CardTitle>
						<CardDescription>Loading placeholders.</CardDescription>
					</CardHeader>
					<CardContent className="flex flex-col gap-3">
						<Skeleton className="h-4 w-full" />
						<Skeleton className="h-4 w-4/5" />
						<div className="flex gap-2">
							<Skeleton className="size-10" />
							<div className="flex flex-1 flex-col gap-2">
								<Skeleton className="h-3 w-32" />
								<Skeleton className="h-3 w-full" />
							</div>
						</div>
					</CardContent>
				</Card>
			</div>
		</div>
	);
}
