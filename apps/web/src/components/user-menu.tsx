import { HelpCircleIcon, MoreVerticalIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";

import {
	Avatar,
	AvatarFallback,
	AvatarImage,
} from "@wagesav3/ui/components/avatar";
import { Button } from "@wagesav3/ui/components/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@wagesav3/ui/components/dropdown-menu";
import {
	Item,
	ItemActions,
	ItemContent,
	ItemMedia,
	ItemTitle,
} from "@wagesav3/ui/components/item";
import { Skeleton } from "@wagesav3/ui/components/skeleton";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@wagesav3/ui/components/tooltip";
import { authClient } from "~/features/auth/client";
import { AUTH_QUERY_KEY, useAuth } from "~/features/auth/query";
import { notifyExtension } from "~/features/extension-bridge/notify";

function getInitials(name: string) {
	const parts = name.trim().split(/\s+/).filter(Boolean);

	if (parts.length === 0) {
		return "?";
	}

	if (parts.length === 1) {
		return parts[0].slice(0, 2).toUpperCase();
	}

	return (parts[0][0] + parts.at(-1)[0]).toUpperCase();
}

export default function UserMenu() {
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const { data: session, isPending } = useAuth();

	if (isPending) {
		return <Skeleton className="h-10 w-full" />;
	}

	if (!session) {
		return (
			<div className="flex w-full items-center gap-2">
				<Link to="/login" className="flex-1">
					<Button variant="outline" className="w-full">
						Sign In
					</Button>
				</Link>
				<Tooltip>
					<TooltipTrigger>
						<span className="text-muted-foreground hover:text-foreground inline-flex size-5 cursor-help items-center justify-center rounded-sm transition-colors">
							<HugeiconsIcon icon={HelpCircleIcon} size={16} />
						</span>
					</TooltipTrigger>
					<TooltipContent side="top">
						With an account, you can add job details and deductions — such as
						taxes and retirement contributions — for more accurate net earnings
						instead of gross estimates.
					</TooltipContent>
				</Tooltip>
			</div>
		);
	}

	const { user } = session;
	// SAFETY: OAuth-linked accounts may include `image` even when the session type omits it.
	const image = (user as { image?: string | null }).image ?? undefined;

	return (
		<Item size="sm" className="gap-2 p-0">
			<ItemMedia>
				<Avatar className="size-8">
					{image ? <AvatarImage src={image} alt={user.name} /> : null}
					<AvatarFallback>{getInitials(user.name)}</AvatarFallback>
				</Avatar>
			</ItemMedia>
			<ItemContent>
				<ItemTitle className="font-mono text-sm">{user.name}</ItemTitle>
			</ItemContent>
			<ItemActions>
				<DropdownMenu>
					<DropdownMenuTrigger
						render={
							<Button
								variant="ghost"
								size="icon"
								className="text-muted-foreground hover:text-foreground size-7"
								aria-label="Account menu"
							/>
						}
					>
						<HugeiconsIcon icon={MoreVerticalIcon} size={16} />
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end" className="bg-card">
						<DropdownMenuGroup>
							<DropdownMenuLabel>My Account</DropdownMenuLabel>
							<DropdownMenuSeparator />
							<DropdownMenuItem>{user.email}</DropdownMenuItem>
							<DropdownMenuItem
								variant="destructive"
								onClick={() => {
									void authClient.signOut({
										fetchOptions: {
											onSuccess: () => {
												queryClient.setQueryData([AUTH_QUERY_KEY], null);
												notifyExtension("logout");
												void navigate({
													to: "/",
												});
											},
										},
									});
								}}
							>
								Sign Out
							</DropdownMenuItem>
						</DropdownMenuGroup>
					</DropdownMenuContent>
				</DropdownMenu>
			</ItemActions>
		</Item>
	);
}
