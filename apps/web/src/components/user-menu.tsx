import { HelpCircleIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";

import { Button } from "@wageslav3/ui/components/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@wageslav3/ui/components/dropdown-menu";
import { Skeleton } from "@wageslav3/ui/components/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@wageslav3/ui/components/tooltip";
import { authClient } from "~/features/auth/client";
import { AUTH_QUERY_KEY, useAuth } from "~/features/auth/query";

export default function UserMenu() {
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const { data: session, isPending } = useAuth();

	if (isPending) {
		return <Skeleton className="h-8 w-full" />;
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
						With an account, you can add job details and deductions — such as taxes and retirement
						contributions — for more accurate net earnings instead of gross estimates.
					</TooltipContent>
				</Tooltip>
			</div>
		);
	}

	return (
		<DropdownMenu>
			<DropdownMenuTrigger render={<Button variant="outline" />}>
				{session.user.name}
			</DropdownMenuTrigger>
			<DropdownMenuContent className="bg-card">
				<DropdownMenuGroup>
					<DropdownMenuLabel>My Account</DropdownMenuLabel>
					<DropdownMenuSeparator />
					<DropdownMenuItem>{session.user.email}</DropdownMenuItem>
					<DropdownMenuItem
						variant="destructive"
						onClick={() => {
							void authClient.signOut({
								fetchOptions: {
									onSuccess: () => {
										queryClient.setQueryData([AUTH_QUERY_KEY], null);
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
	);
}
