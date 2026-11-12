import { useForm } from "@tanstack/react-form";
import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { COUNTRIES, countryCodeEnum } from "@wagesav3/schemas";
import { Button } from "@wagesav3/ui/components/button";
import { Checkbox } from "@wagesav3/ui/components/checkbox";
import {
	Field,
	FieldDescription,
	FieldError,
	FieldGroup,
	FieldLabel,
} from "@wagesav3/ui/components/field";
import { Input } from "@wagesav3/ui/components/input";
import { Label } from "@wagesav3/ui/components/label";
import {
	Select,
	SelectContent,
	SelectGroup,
	SelectItem,
	SelectSeparator,
	SelectTrigger,
	SelectValue,
} from "@wagesav3/ui/components/select";
import { createJob } from "~/data/job/create-job";
import { notifyExtension } from "~/features/extension-bridge/notify";
import { useHomeCountry } from "~/features/timer";
import { majorToMinor } from "~/lib/money";
import {
	isSupportedCurrency,
	SUPPORTED_CURRENCY_CODES,
} from "~/lib/unique-currencies";

const DEFAULT_ANNUAL_HOURS = 2080;

// Radix Select can't use an empty-string item value, so "no country" needs a sentinel.
const NO_COUNTRY = "__none__";

/** Shown first in the country picker — US first, then other common Western markets. */
const PREFERRED_COUNTRY_CODES = ["US", "GB", "CA", "AU", "DE", "FR"] as const;

const PREFERRED_COUNTRY_CODE_SET = new Set<string>(PREFERRED_COUNTRY_CODES);

const COUNTRY_BY_CODE = new Map(
	COUNTRIES.map((country) => [country.code, country])
);

const preferredCountries = PREFERRED_COUNTRY_CODES.map((code) =>
	COUNTRY_BY_CODE.get(code)!
);

const otherCountries = COUNTRIES.filter(
	(country) => !PREFERRED_COUNTRY_CODE_SET.has(country.code)
);

const formSchema = z
	.object({
		name: z.string().trim().min(1, "Name is required").max(100),
		wageType: z.enum(["HOURLY", "SALARY"]),
		hourlyRate: z.string(),
		annualSalary: z.string(),
		annualHours: z.string(),
		currency: z.string().refine(isSupportedCurrency, {
			message: "Pick a supported currency",
		}),
		// Stored as the sentinel or an ISO code; converted to a real code (or omitted) on submit.
		countryCode: z.string(),
		setActive: z.boolean(),
	})
	.superRefine((value, ctx) => {
		if (value.wageType === "HOURLY") {
			const rate = Number.parseFloat(value.hourlyRate);

			if (!Number.isFinite(rate) || rate <= 0) {
				ctx.addIssue({
					code: "custom",
					message: "Enter a valid hourly rate",
					path: ["hourlyRate"],
				});
			}

			return;
		}

		const salary = Number.parseFloat(value.annualSalary);
		const hours = Number.parseInt(value.annualHours, 10);

		if (!Number.isFinite(salary) || salary <= 0) {
			ctx.addIssue({
				code: "custom",
				message: "Enter a valid annual salary",
				path: ["annualSalary"],
			});
		}

		if (!Number.isFinite(hours) || hours <= 0) {
			ctx.addIssue({
				code: "custom",
				message: "Enter valid annual hours",
				path: ["annualHours"],
			});
		}
	});

type FormValues = z.infer<typeof formSchema>;

export function CreateJobForm() {
	const router = useRouter();
	const homeCountry = useHomeCountry();
	const [submitError, setSubmitError] = useState<string | null>(null);

	const form = useForm({
		defaultValues: {
			name: "",
			wageType: "HOURLY",
			hourlyRate: "",
			annualSalary: "",
			annualHours: String(DEFAULT_ANNUAL_HOURS),
			currency: homeCountry.currency,
			countryCode: homeCountry.code,
			setActive: true,
		},
		validators: {
			onSubmit: ({ value }) => {
				const result = formSchema.safeParse(value);

				if (!result.success) {
					return result.error.issues.map((issue) => issue.message).join(", ");
				}

				return;
			},
		},
		onSubmit: async ({ value }) => {
			setSubmitError(null);

			const parsed = formSchema.parse(value);

			const countryCode =
				parsed.countryCode && parsed.countryCode !== NO_COUNTRY
					? countryCodeEnum.parse(parsed.countryCode)
					: undefined;

			try {
				await createJob({
					data:
						parsed.wageType === "HOURLY"
							? {
									name: parsed.name,
									wageType: "HOURLY",
									hourlyRateMinor: majorToMinor(
										Number.parseFloat(parsed.hourlyRate)
									),
									currency: parsed.currency,
									countryCode,
									setActive: parsed.setActive,
								}
							: {
									name: parsed.name,
									wageType: "SALARY",
									annualSalaryMinor: majorToMinor(
										Number.parseFloat(parsed.annualSalary)
									),
									annualHours: Number.parseInt(parsed.annualHours, 10),
									currency: parsed.currency,
									countryCode,
									setActive: parsed.setActive,
								},
				});

				notifyExtension("jobChange");
				toast.success("Job created");
				form.reset();
				await router.invalidate();
			} catch (error) {
				const message =
					error instanceof Error ? error.message : "Failed to create job";

				setSubmitError(message);
				toast.error(message);
			}
		},
	});

	return (
		<form
			className="flex flex-col gap-6"
			onSubmit={(event) => {
				event.preventDefault();
				event.stopPropagation();
				void form.handleSubmit();
			}}
		>
			<FieldGroup>
				<form.Field
					name="name"
					validators={{
						onBlur: ({ value }) =>
							value.trim().length === 0 ? "Name is required" : undefined,
					}}
				>
					{(field) => (
						<Field data-invalid={field.state.meta.errors.length > 0}>
							<FieldLabel
								htmlFor={field.name}
								className="font-mono text-xs tracking-[0.2em] uppercase"
							>
								Job name
							</FieldLabel>
							<Input
								id={field.name}
								name={field.name}
								value={field.state.value}
								onBlur={field.handleBlur}
								onChange={(event) => {
									field.handleChange(event.target.value);
								}}
								placeholder="Freelance design"
								className="font-mono"
							/>
							{field.state.meta.isTouched && field.state.meta.errors[0] ? (
								<FieldError>{String(field.state.meta.errors[0])}</FieldError>
							) : null}
						</Field>
					)}
				</form.Field>

				<form.Field name="wageType">
					{(field) => (
						<Field>
							<FieldLabel className="font-mono text-xs tracking-[0.2em] uppercase">
								Pay type
							</FieldLabel>
							<Select
								value={field.state.value}
								onValueChange={(value) => {
									if (value === "HOURLY" || value === "SALARY") {
										field.handleChange(value);
									}
								}}
							>
								<SelectTrigger className="w-full font-mono">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="HOURLY">Hourly</SelectItem>
									<SelectItem value="SALARY">Salary</SelectItem>
								</SelectContent>
							</Select>
						</Field>
					)}
				</form.Field>

				<form.Field
					name="currency"
					validators={{
						onBlur: ({ value }) =>
							isSupportedCurrency(value)
								? undefined
								: "Pick a supported currency",
					}}
				>
					{(field) => (
						<Field data-invalid={field.state.meta.errors.length > 0}>
							<FieldLabel className="font-mono text-xs tracking-[0.2em] uppercase">
								Currency
							</FieldLabel>
							<FieldDescription>
								Wage amounts for this job are stored in this currency.
							</FieldDescription>
							<Select
								value={field.state.value}
								onValueChange={(value) => {
									if (value) {
										field.handleChange(value);
									}
								}}
							>
								<SelectTrigger className="w-full font-mono" id={field.name}>
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									{SUPPORTED_CURRENCY_CODES.map((code) => (
										<SelectItem key={code} value={code}>
											{code}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
							{field.state.meta.isTouched && field.state.meta.errors[0] ? (
								<FieldError>{String(field.state.meta.errors[0])}</FieldError>
							) : null}
						</Field>
					)}
				</form.Field>

				<form.Field name="countryCode">
					{(field) => (
						<Field>
							<FieldLabel className="font-mono text-xs tracking-[0.2em] uppercase">
								Country
							</FieldLabel>
							<FieldDescription>
								Where this pay is based. Used to show what it's worth elsewhere.
								Optional.
							</FieldDescription>
							<Select
								value={field.state.value}
								onValueChange={(value) => {
									if (value) {
										field.handleChange(value);
									}
								}}
							>
								<SelectTrigger className="w-full font-mono" id={field.name}>
									<SelectValue placeholder="Not specified" />
								</SelectTrigger>
								<SelectContent
									className="max-h-80"
									alignItemWithTrigger={false}
								>
									<SelectItem value={NO_COUNTRY}>Not specified</SelectItem>
									<SelectGroup>
										{preferredCountries.map((country) => (
											<SelectItem key={country.code} value={country.code}>
												{country.name}
											</SelectItem>
										))}
									</SelectGroup>
									<SelectSeparator />
									<SelectGroup>
										{otherCountries.map((country) => (
											<SelectItem key={country.code} value={country.code}>
												{country.name}
											</SelectItem>
										))}
									</SelectGroup>
								</SelectContent>
							</Select>
						</Field>
					)}
				</form.Field>

				<form.Subscribe
					selector={(state) => ({
						wageType: state.values.wageType,
						currency: state.values.currency,
					})}
				>
					{({ wageType, currency }) =>
						wageType === "HOURLY" ? (
							<form.Field
								name="hourlyRate"
								validators={{
									onBlur: ({ value }) => {
										const rate = Number.parseFloat(value);

										if (!Number.isFinite(rate) || rate <= 0) {
											return "Enter a valid hourly rate";
										}

										return;
									},
								}}
							>
								{(field) => (
									<Field data-invalid={field.state.meta.errors.length > 0}>
										<FieldLabel
											htmlFor={field.name}
											className="font-mono text-xs tracking-[0.2em] uppercase"
										>
											Hourly rate
										</FieldLabel>
										<FieldDescription>
											In {currency} per hour before deductions.
										</FieldDescription>
										<Input
											id={field.name}
											name={field.name}
											type="number"
											inputMode="decimal"
											min="0"
											step="0.01"
											value={field.state.value}
											onBlur={field.handleBlur}
											onChange={(event) => {
												field.handleChange(event.target.value);
											}}
											placeholder="25"
											className="font-mono tabular-nums"
										/>
										{field.state.meta.isTouched &&
										field.state.meta.errors[0] ? (
											<FieldError>
												{String(field.state.meta.errors[0])}
											</FieldError>
										) : null}
									</Field>
								)}
							</form.Field>
						) : (
							<>
								<form.Field
									name="annualSalary"
									validators={{
										onBlur: ({ value }) => {
											const salary = Number.parseFloat(value);

											if (!Number.isFinite(salary) || salary <= 0) {
												return "Enter a valid annual salary";
											}

											return;
										},
									}}
								>
									{(field) => (
										<Field data-invalid={field.state.meta.errors.length > 0}>
											<FieldLabel
												htmlFor={field.name}
												className="font-mono text-xs tracking-[0.2em] uppercase"
											>
												Annual salary
											</FieldLabel>
											<FieldDescription>
												Total per year in {currency} before deductions.
											</FieldDescription>
											<Input
												id={field.name}
												name={field.name}
												type="number"
												inputMode="decimal"
												min="0"
												step="1"
												value={field.state.value}
												onBlur={field.handleBlur}
												onChange={(event) => {
													field.handleChange(event.target.value);
												}}
												placeholder="80000"
												className="font-mono tabular-nums"
											/>
											{field.state.meta.isTouched &&
											field.state.meta.errors[0] ? (
												<FieldError>
													{String(field.state.meta.errors[0])}
												</FieldError>
											) : null}
										</Field>
									)}
								</form.Field>
								<form.Field
									name="annualHours"
									validators={{
										onBlur: ({ value }) => {
											const hours = Number.parseInt(value, 10);

											if (!Number.isFinite(hours) || hours <= 0) {
												return "Enter valid annual hours";
											}

											return;
										},
									}}
								>
									{(field) => (
										<Field data-invalid={field.state.meta.errors.length > 0}>
											<FieldLabel
												htmlFor={field.name}
												className="font-mono text-xs tracking-[0.2em] uppercase"
											>
												Annual hours
											</FieldLabel>
											<FieldDescription>
												Used to derive an effective hourly rate (
												{DEFAULT_ANNUAL_HOURS} is typical).
											</FieldDescription>
											<Input
												id={field.name}
												name={field.name}
												type="number"
												inputMode="numeric"
												min="1"
												step="1"
												value={field.state.value}
												onBlur={field.handleBlur}
												onChange={(event) => {
													field.handleChange(event.target.value);
												}}
												className="font-mono tabular-nums"
											/>
											{field.state.meta.isTouched &&
											field.state.meta.errors[0] ? (
												<FieldError>
													{String(field.state.meta.errors[0])}
												</FieldError>
											) : null}
											<p
												data-testid="annual-hours-warning"
												className="border-border/60 bg-muted/40 text-muted-foreground rounded-md border px-3 py-2 text-xs"
											>
												This is a rough default. Small differences here (lunch
												breaks, vacation, holidays) add up to hours of your life
												over a year. Ask the AI in the sidebar to walk through
												it — it makes a real difference.
											</p>
										</Field>
									)}
								</form.Field>
							</>
						)
					}
				</form.Subscribe>

				<form.Field name="setActive">
					{(field) => (
						<div className="flex items-center gap-2">
							<Checkbox
								id={field.name}
								checked={field.state.value}
								onCheckedChange={(checked) => {
									field.handleChange(Boolean(checked));
								}}
							/>
							<Label htmlFor={field.name} className="font-mono text-xs">
								Use this job on the timer
							</Label>
						</div>
					)}
				</form.Field>
			</FieldGroup>

			{submitError ? (
				<p className="text-destructive text-sm">{submitError}</p>
			) : null}

			<form.Subscribe
				selector={(state) => ({
					canSubmit: state.canSubmit,
					isSubmitting: state.isSubmitting,
				})}
			>
				{({ canSubmit, isSubmitting }) => (
					<Button
						type="submit"
						disabled={!canSubmit || isSubmitting}
						className="w-fit font-mono"
					>
						{isSubmitting ? "Creating…" : "Create job"}
					</Button>
				)}
			</form.Subscribe>
		</form>
	);
}
