import { z } from "zod";

import {
	Item,
	ItemContent,
	ItemGroup,
	ItemTitle,
} from "@wagesav3/ui/components/item";

export interface ChoiceOption {
	label: string;
	value: string;
}

const suggestChoicesArgsSchema = z.object({
	choices: z
		.array(
			z.object({
				label: z.string().min(1),
				value: z.string().min(1).optional(),
			})
		)
		.min(2)
		.max(6),
});

export function ChoiceCards({
	choices,
	disabled,
	onPick,
}: {
	choices: ChoiceOption[];
	disabled?: boolean;
	onPick: (value: string) => void;
}) {
	return (
		<ItemGroup
			className="max-w-[min(100%,20rem)] gap-2"
			aria-label="Suggested answers"
		>
			{choices.map((choice) => (
				<Item
					key={choice.value}
					variant="muted"
					size="sm"
					render={
						<button
							type="button"
							disabled={disabled}
							aria-label={choice.label}
							onClick={() => {
								onPick(choice.value);
							}}
						/>
					}
					className="cursor-pointer text-left disabled:cursor-not-allowed disabled:opacity-50"
				>
					<ItemContent>
						<ItemTitle className="font-normal">{choice.label}</ItemTitle>
					</ItemContent>
				</Item>
			))}
		</ItemGroup>
	);
}

export function parseSuggestChoicesArgs(args: string): ChoiceOption[] | null {
	let parsed: unknown;

	try {
		parsed = JSON.parse(args);
	} catch {
		return null;
	}

	const result = suggestChoicesArgsSchema.safeParse(parsed);

	if (!result.success) {
		return null;
	}

	return result.data.choices.map((choice) => ({
		label: choice.label.trim(),
		value: (choice.value ?? choice.label).trim(),
	}));
}
