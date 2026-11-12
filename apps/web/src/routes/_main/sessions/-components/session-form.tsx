import { useForm } from "@tanstack/react-form";
import { useMemo, useState } from "react";
import { z } from "zod";

import { Button } from "@wagesav3/ui/components/button";
import { DialogClose, DialogFooter } from "@wagesav3/ui/components/dialog";
import {
	Field,
	FieldDescription,
	FieldError,
	FieldGroup,
	FieldLabel,
} from "@wagesav3/ui/components/field";
import { Input } from "@wagesav3/ui/components/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@wagesav3/ui/components/select";
import { Textarea } from "@wagesav3/ui/components/textarea";
import type { TimerSnapshotJob } from "~/data/timer/get-timer-snapshot";
import { dateToInputValue, inputValueToDate } from "~/lib/datetime-local";

const breakSchema = z.object({
	id: z.string().optional(),
	startedAt: z.coerce.date(),
	endedAt: z.coerce.date(),
});

export const sessionFormSchema = z
	.object({
		jobId: z.string().min(1, "Pick a job"),
		timeMode: z.enum(["endTime", "duration"]),
		startedAt: z.coerce.date(),
		endedAt: z.coerce.date().optional(),
		durationHours: z.number().int().min(0).optional(),
		durationMinutes: z.number().int().min(0).max(59).optional(),
		note: z.string().trim().max(2000).optional(),
		breaks: z.array(breakSchema),
	})
	.superRefine((v, ctx) => {
		const start = v.startedAt.getTime();
		const end = computeEndedAt(v).getTime();

		if (!Number.isFinite(end)) {
			ctx.addIssue({
				code: "custom",
				message: "Enter an end time or duration",
				path: ["endedAt"],
			});

			return;
		}

		if (end <= start) {
			ctx.addIssue({
				code: "custom",
				message: "End must be after start",
				path: v.timeMode === "endTime" ? ["endedAt"] : ["durationHours"],
			});

			return;
		}

		const sorted = [...v.breaks]
			.map((b, i) => ({ ...b, originalIndex: i }))
			.sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());

		let prevEnd = -Infinity;

		for (const br of sorted) {
			const s = br.startedAt.getTime();
			const e = br.endedAt.getTime();

			if (e <= s) {
				ctx.addIssue({
					code: "custom",
					message: "Break end must be after its start",
					path: ["breaks", br.originalIndex, "endedAt"],
				});
			}

			if (s < start || e > end) {
				ctx.addIssue({
					code: "custom",
					message: "Break must lie inside the session window",
					path: ["breaks", br.originalIndex],
				});
			}

			if (s < prevEnd) {
				ctx.addIssue({
					code: "custom",
					message: "Breaks must not overlap",
					path: ["breaks", br.originalIndex],
				});
			}

			prevEnd = Math.max(prevEnd, e);
		}
	});

type SessionFormValues = z.infer<typeof sessionFormSchema>;

export interface SessionFormParsed {
	jobId: string;
	startedAt: Date;
	endedAt: Date;
	note: string | null;
	breaks: { id?: string; startedAt: Date; endedAt: Date }[];
}

function computeEndedAt(v: {
	timeMode: "endTime" | "duration";
	startedAt: Date;
	endedAt?: Date;
	durationHours?: number;
	durationMinutes?: number;
}): Date {
	if (v.timeMode === "endTime") {
		return v.endedAt ?? new Date(Number.NaN);
	}

	const hours = v.durationHours ?? 0;
	const minutes = v.durationMinutes ?? 0;
	const totalMs = (hours * 60 + minutes) * 60_000;

	if (totalMs <= 0) {
		return new Date(Number.NaN);
	}

	return new Date(v.startedAt.getTime() + totalMs);
}

export interface SessionFormProps {
	mode: "create" | "edit";
	jobs: readonly TimerSnapshotJob[];
	initialValues?: Partial<SessionFormValues> & {
		jobId: string;
		startedAt: Date;
	};
	submitLabel: string;
	onSubmit: (parsed: SessionFormParsed) => Promise<void>;
	onCancel?: () => void;
}

const FALLBACK_DATE = () => new Date();

export function SessionForm({
	mode,
	jobs,
	initialValues,
	submitLabel,
	onSubmit,
	onCancel,
}: SessionFormProps) {
	const [submitError, setSubmitError] = useState<string | null>(null);

	const defaultValues: SessionFormValues = {
		jobId: initialValues?.jobId ?? jobs[0]?.id ?? "",
		timeMode: initialValues?.timeMode ?? "endTime",
		startedAt: initialValues?.startedAt ?? FALLBACK_DATE(),
		endedAt: initialValues?.endedAt,
		durationHours: initialValues?.durationHours,
		durationMinutes: initialValues?.durationMinutes,
		note: initialValues?.note ?? "",
		breaks: initialValues?.breaks ?? [],
	};

	const form = useForm({
		defaultValues,
		validators: {
			onSubmit: ({ value }) => {
				const result = sessionFormSchema.safeParse(value);

				if (!result.success) {
					return result.error.issues.map((i) => i.message).join(", ");
				}

				return;
			},
		},
		onSubmit: async ({ value }) => {
			setSubmitError(null);
			const parsed = sessionFormSchema.parse(value);
			const endedAt = computeEndedAt(parsed);

			try {
				await onSubmit({
					jobId: parsed.jobId,
					startedAt: parsed.startedAt,
					endedAt,
					note: parsed.note && parsed.note.length > 0 ? parsed.note : null,
					breaks: parsed.breaks.map((b) => ({
						id: b.id,
						startedAt: b.startedAt,
						endedAt: b.endedAt,
					})),
				});
			} catch (error) {
				const message =
					error instanceof Error ? error.message : "Failed to save session";

				setSubmitError(message);
			}
		},
	});

	const jobIsLocked = mode === "edit";

	const lockedJob = jobIsLocked
		? jobs.find((j) => j.id === defaultValues.jobId)
		: undefined;

	const jobItems = useMemo(
		() => jobs.map((job) => ({ value: job.id, label: job.name })),
		[jobs]
	);

	return (
		<form
			className="min-w-0"
			onSubmit={(event) => {
				event.preventDefault();
				event.stopPropagation();
				void form.handleSubmit();
			}}
		>
			<div className="no-scrollbar -mx-4 max-h-[50vh] min-w-0 overflow-x-hidden overflow-y-auto px-4 pb-4">
				<FieldGroup>
					<form.Field
						name="jobId"
						validators={{
							onBlur: ({ value }) =>
								value.length === 0 ? "Pick a job" : undefined,
						}}
					>
						{(field) => (
							<Field data-invalid={field.state.meta.errors.length > 0}>
								<FieldLabel className="font-mono text-xs tracking-[0.2em] uppercase">
									Job
								</FieldLabel>
								{jobIsLocked ? (
									<p className="font-mono text-sm">{lockedJob?.name ?? "—"}</p>
								) : (
									<Select
										items={jobItems}
										value={field.state.value}
										onValueChange={(value) => {
											if (value) {
												field.handleChange(value);
											}
										}}
									>
										<SelectTrigger className="w-full font-mono">
											<SelectValue placeholder="Pick a job" />
										</SelectTrigger>
										<SelectContent>
											{jobs.map((job) => (
												<SelectItem key={job.id} value={job.id}>
													{job.name}
												</SelectItem>
											))}
										</SelectContent>
									</Select>
								)}
								{field.state.meta.isTouched && field.state.meta.errors[0] ? (
									<FieldError>{String(field.state.meta.errors[0])}</FieldError>
								) : null}
							</Field>
						)}
					</form.Field>

					<form.Field name="startedAt">
						{(field) => (
							<Field>
								<FieldLabel
									htmlFor={field.name}
									className="font-mono text-xs tracking-[0.2em] uppercase"
								>
									Start
								</FieldLabel>
								<Input
									id={field.name}
									name={field.name}
									type="datetime-local"
									value={dateToInputValue(field.state.value)}
									onBlur={field.handleBlur}
									onChange={(e) => {
										field.handleChange(inputValueToDate(e.target.value));
									}}
									className="font-mono"
								/>
							</Field>
						)}
					</form.Field>

					<form.Field name="timeMode">
						{(field) => (
							<Field>
								<FieldLabel className="font-mono text-xs tracking-[0.2em] uppercase">
									Time mode
								</FieldLabel>
								<div className="flex gap-2">
									<Button
										type="button"
										variant={
											field.state.value === "endTime" ? "default" : "outline"
										}
										size="sm"
										className="font-mono text-xs"
										onClick={() => {
											field.handleChange("endTime");
										}}
									>
										End time
									</Button>
									<Button
										type="button"
										variant={
											field.state.value === "duration" ? "default" : "outline"
										}
										size="sm"
										className="font-mono text-xs"
										onClick={() => {
											field.handleChange("duration");
										}}
									>
										Duration
									</Button>
								</div>
							</Field>
						)}
					</form.Field>

					<form.Subscribe selector={(state) => state.values.timeMode}>
						{(timeMode) =>
							timeMode === "endTime" ? (
								<form.Field name="endedAt">
									{(field) => (
										<Field>
											<FieldLabel
												htmlFor={field.name}
												className="font-mono text-xs tracking-[0.2em] uppercase"
											>
												End
											</FieldLabel>
											<Input
												id={field.name}
												name={field.name}
												type="datetime-local"
												value={
													field.state.value
														? dateToInputValue(field.state.value)
														: ""
												}
												onBlur={field.handleBlur}
												onChange={(e) => {
													field.handleChange(
														e.target.value
															? inputValueToDate(e.target.value)
															: undefined
													);
												}}
												className="font-mono"
											/>
										</Field>
									)}
								</form.Field>
							) : (
								<div className="grid grid-cols-2 gap-4">
									<form.Field name="durationHours">
										{(field) => (
											<Field>
												<FieldLabel
													htmlFor={field.name}
													className="font-mono text-xs tracking-[0.2em] uppercase"
												>
													Hours
												</FieldLabel>
												<Input
													id={field.name}
													name={field.name}
													type="number"
													inputMode="numeric"
													min="0"
													step="1"
													value={field.state.value ?? ""}
													onBlur={field.handleBlur}
													onChange={(e) => {
														const next =
															e.target.value === ""
																? undefined
																: Number(e.target.value);

														field.handleChange(next);
													}}
													className="font-mono tabular-nums"
												/>
											</Field>
										)}
									</form.Field>
									<form.Field name="durationMinutes">
										{(field) => (
											<Field>
												<FieldLabel
													htmlFor={field.name}
													className="font-mono text-xs tracking-[0.2em] uppercase"
												>
													Minutes
												</FieldLabel>
												<Input
													id={field.name}
													name={field.name}
													type="number"
													inputMode="numeric"
													min="0"
													max="59"
													step="1"
													value={field.state.value ?? ""}
													onBlur={field.handleBlur}
													onChange={(e) => {
														const next =
															e.target.value === ""
																? undefined
																: Number(e.target.value);

														field.handleChange(next);
													}}
													className="font-mono tabular-nums"
												/>
											</Field>
										)}
									</form.Field>
								</div>
							)
						}
					</form.Subscribe>

					<form.Field name="note">
						{(field) => (
							<Field>
								<FieldLabel
									htmlFor={field.name}
									className="font-mono text-xs tracking-[0.2em] uppercase"
								>
									Note
								</FieldLabel>
								<FieldDescription>
									Optional. What you worked on, anything to remember.
								</FieldDescription>
								<Textarea
									id={field.name}
									name={field.name}
									value={field.state.value ?? ""}
									onBlur={field.handleBlur}
									onChange={(e) => {
										field.handleChange(e.target.value);
									}}
									rows={3}
									className="font-mono"
								/>
							</Field>
						)}
					</form.Field>

					<form.Field name="breaks" mode="array">
						{(field) => (
							<Field className="min-w-0">
								<FieldLabel className="font-mono text-xs tracking-[0.2em] uppercase">
									Breaks
								</FieldLabel>
								<FieldDescription>
									Time within this session you weren't working. Subtracted from
									billable time.
								</FieldDescription>
								<div className="flex min-w-0 flex-col gap-3">
									{field.state.value.map((_, index) => (
										<div
											// biome-ignore lint/suspicious/noArrayIndexKey: indices are stable for the lifetime of the form
											key={index} // eslint-disable-line react/no-array-index-key -- stable for form lifetime
											className="border-border bg-muted/30 grid min-w-0 grid-cols-1 gap-3 rounded-md border p-3 @min-[480px]/field-group:grid-cols-2 @min-[480px]/field-group:items-end"
										>
											<form.Field name={`breaks[${index}].startedAt`}>
												{(subField) => (
													<Field className="min-w-0">
														<FieldLabel
															htmlFor={subField.name}
															className="font-mono text-[10px] tracking-[0.2em] uppercase"
														>
															Start
														</FieldLabel>
														<Input
															id={subField.name}
															type="datetime-local"
															value={
																subField.state.value
																	? dateToInputValue(subField.state.value)
																	: ""
															}
															onChange={(e) => {
																subField.handleChange(
																	inputValueToDate(e.target.value)
																);
															}}
															className="font-mono"
														/>
													</Field>
												)}
											</form.Field>
											<form.Field name={`breaks[${index}].endedAt`}>
												{(subField) => (
													<Field className="min-w-0">
														<FieldLabel
															htmlFor={subField.name}
															className="font-mono text-[10px] tracking-[0.2em] uppercase"
														>
															End
														</FieldLabel>
														<Input
															id={subField.name}
															type="datetime-local"
															value={
																subField.state.value
																	? dateToInputValue(subField.state.value)
																	: ""
															}
															onChange={(e) => {
																subField.handleChange(
																	inputValueToDate(e.target.value)
																);
															}}
															className="font-mono"
														/>
													</Field>
												)}
											</form.Field>
											<Button
												type="button"
												variant="ghost"
												className="justify-self-end font-mono text-xs @min-[480px]/field-group:col-span-2"
												onClick={() => {
													field.removeValue(index);
												}}
											>
												Remove
											</Button>
										</div>
									))}
									<Button
										type="button"
										variant="outline"
										className="w-fit font-mono text-xs"
										onClick={() => {
											const now = new Date();
											field.pushValue({
												startedAt: now,
												endedAt: new Date(now.getTime() + 15 * 60_000),
											});
										}}
									>
										Add break
									</Button>
								</div>
							</Field>
						)}
					</form.Field>
				</FieldGroup>

				{submitError ? (
					<p className="text-destructive mt-4 text-sm">{submitError}</p>
				) : null}
			</div>

			<DialogFooter>
				{onCancel ? (
					<DialogClose
						render={
							<Button type="button" variant="outline" className="font-mono" />
						}
					>
						Cancel
					</DialogClose>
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
							className="font-mono"
						>
							{isSubmitting ? "Saving…" : submitLabel}
						</Button>
					)}
				</form.Subscribe>
			</DialogFooter>
		</form>
	);
}
