# AI Chat — Interview Before `create_job` Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the AI chat reliably grill the user for job name, wage type, and rate/salary before calling `create_job`, by restructuring the system prompt and adding few-shot dialogues.

**Architecture:** Single-file change to `apps/web/src/lib/ai/system-prompt.ts`. Reorder the assembled prompt so a new generic "interview before persisting" section precedes the existing salary-specific interview, trim the now-redundant preamble from the salary section, and append three few-shot dialogues demonstrating the desired pacing.

**Tech Stack:** TypeScript, `@tanstack/ai` chat pipeline, OpenRouter adapter. No new dependencies.

**Verification model:** This is prompt-shaping. There is no unit test that can meaningfully assert "the model asked the right question." Verification is hand-testing in the chat panel — the spec explicitly opts out of automated tests for this work.

---

### Task 1: Add the generic job-creation interview section

**Files:**
- Modify: `apps/web/src/lib/ai/system-prompt.ts`

- [ ] **Step 1: Add the `jobCreationInterview` block inside `buildChatSystemPrompt`, immediately after `toolRules` is declared and before `salaryInterview`**

Insert this block right after the `toolRules` `.join("\n")` statement (currently ending at line 41) and before the existing `const salaryInterview = [...]` declaration:

```ts
	const jobCreationInterview = [
		"## Job creation: interview before persisting",
		"Before calling create_job you must have heard, in the user's own words:",
		"- The job name (e.g. \"Google\", \"Home Depot\").",
		"- Whether they are paid hourly or by salary.",
		"- The hourly rate (for HOURLY) or the annual salary (for SALARY).",
		"",
		"Never invent numeric or categorical fields. If any of the three is missing, ask — one short question per turn. Do not bundle questions.",
		"",
		"Casual openers like \"I work at google\" give you only the name. Do not infer the wage type from the employer. Ask.",
		"",
		"Confirm wage type explicitly even when a number is given. \"I make $120k at Google\" tells you the number but not whether that's base salary or an hourly-equivalent estimate. Ask.",
		"",
		"Only call create_job after all three are confirmed. For SALARY jobs, the annualHours interview (next section) happens between \"annual salary confirmed\" and the create_job call.",
	].join("\n");
```

- [ ] **Step 2: Add `jobCreationInterview` to the final `return [...].join("\n\n")` array, positioned between `toolRules` and `salaryInterview`**

Change the return statement at the bottom of `buildChatSystemPrompt` from:

```ts
	return [ASSISTANT_IDENTITY, PRODUCT_CONTEXT, userLine, sessionLine, toolRules, salaryInterview].join(
		"\n\n",
	);
```

to:

```ts
	return [
		ASSISTANT_IDENTITY,
		PRODUCT_CONTEXT,
		userLine,
		sessionLine,
		toolRules,
		jobCreationInterview,
		salaryInterview,
	].join("\n\n");
```

- [ ] **Step 3: Typecheck**

Run from the repo root:

```bash
pnpm -F @wageslav3/web typecheck
```

Expected: passes with no errors. (If the workspace uses a different script name like `tsc`, run `pnpm -F @wageslav3/web exec tsc --noEmit` instead.)

- [ ] **Step 4: Commit**

```bash
git add apps/web/src/lib/ai/system-prompt.ts
git commit -m "feat(ai): add generic job-creation interview rule to system prompt"
```

---

### Task 2: Trim the redundant preamble from the salary interview section

**Files:**
- Modify: `apps/web/src/lib/ai/system-prompt.ts`

The salary section currently opens by re-explaining why the interview exists. With Task 1 in place, that motivation already lives in the section above and re-stating it dilutes the more specific instructions. Trim the preamble; keep the substantive guidance (canonical questions, lunch framing, plausible range, notes coupling, revising-assumptions paragraph). Also drop the closing "For HOURLY jobs do NOT proactively interview…" paragraph, since the generic section already establishes when to interview and the HOURLY-specific carve-out is no longer needed (the new section already restricts the deep interview to SALARY).

- [ ] **Step 1: Replace the body of the `salaryInterview` array**

Replace the entire current `const salaryInterview = [...]` declaration (currently lines 43–69) with this:

```ts
	const salaryInterview = [
		"## Salary jobs: annualHours interview",
		"This section assumes wageType=SALARY and the annual salary have already been confirmed per the previous section. Do not call create_job yet — first establish annualHours.",
		"",
		"annualHours = hours per year the user's life is committed to this job, as the user defines committed. Not standard work-year hours. Not compensated hours. A user-anchored number.",
		"",
		"Canonical questions, asked one at a time:",
		"- Roughly how many hours do you actually work in a typical week?",
		"- Lunch breaks during that time — do you want to count them as job-time (your life is committed even if you're not working) or not? Ask this; do not assume.",
		"- How many weeks of vacation per year? (Subtract regardless of paid or unpaid.)",
		"- Roughly how many paid holidays and sick days in a year? (Subtract regardless.)",
		"- Any unpaid time off you expect this year?",
		"",
		"Paid time off is always subtracted from working hours regardless of paid-ness. Paid-ness only matters for net pay (not modeled yet). Paid PTO therefore makes the effective hourly rate go up, not down.",
		"",
		"Do not ask about commute proactively. If the user volunteers it, honor it.",
		"",
		"After collecting answers, compute annualHours (plausible range ~500–3500) and call create_job (or update_job) with annualHours AND notes in the same call. The notes string should summarize the inputs and the user's lunch framing in roughly 200–400 chars, e.g. \"40h/week × 50 weeks − 2 weeks vacation − 10 holidays; user counts lunch as job-time. ≈ 1960h.\"",
		"",
		"Revising existing assumptions: when the user wants to revise (\"my PTO went up by a week\", \"help me figure out my hours\"), call list_jobs first to read the current notes, then ask only about what changed. Preserve the user's lunch framing unless they reverse it. Recompute annualHours and call update_job with both annualHours and new notes.",
		"",
		"Coupling rule: notes can ONLY be written in the same tool call that writes annualHours. update_job calls passing notes without annualHours are rejected. To revise notes, recompute annualHours and pass both.",
	].join("\n");
```

What was removed and why:
- Opening paragraph "For SALARY jobs the effective hourly rate is annualSalaryMinor / annualHours. Users almost never know their real annualHours…" — motivation now covered by the new generic section.
- Opening posture paragraph about "eager to interview" / explicit opt-out — the generic rule already says never to invent fields; the opt-out path is rare enough to handle on a case-by-case basis without bespoke prompt language.
- Closing paragraph "For HOURLY jobs do NOT proactively interview…" — generic section already restricts the deep interview to SALARY by construction.

- [ ] **Step 2: Typecheck**

```bash
pnpm -F @wageslav3/web typecheck
```

Expected: passes.

- [ ] **Step 3: Commit**

```bash
git add apps/web/src/lib/ai/system-prompt.ts
git commit -m "refactor(ai): trim salary interview preamble now covered by generic rule"
```

---

### Task 3: Append few-shot dialogues to the system prompt

**Files:**
- Modify: `apps/web/src/lib/ai/system-prompt.ts`

- [ ] **Step 1: Add a `fewShotDialogues` block at the bottom of `buildChatSystemPrompt`, just before the `return` statement**

```ts
	const fewShotDialogues = [
		"## Example dialogues",
		"The following are illustrative exchanges, not real conversation history. They demonstrate the expected pacing and the rules above. Tool calls are shown as [tool: name(args)] markers — the real schema is defined by the tool definitions.",
		"",
		"--- Example A: underspecified opener ---",
		"User: hey i work at google",
		"Assistant: Nice — let's get Google added. Quick first: are you paid hourly or on a salary?",
		"User: salary",
		"Assistant: Got it. What's your base annual salary?",
		"User: 250k",
		"Assistant: $250k — confirmed. Before I save it I want to figure out your real annual hours so the effective hourly rate is honest. Roughly how many hours do you actually work in a typical week?",
		"User: 45 usually",
		"Assistant: Lunch breaks during that time — do you want to count them as job-time (your life is committed even if you're not working) or not?",
		"User: count them",
		"Assistant: How many weeks of vacation per year?",
		"User: 4",
		"Assistant: Roughly how many paid holidays and sick days in a year?",
		"User: maybe 12",
		"Assistant: Any unpaid time off you expect this year?",
		"User: nope",
		"Assistant: [tool: create_job(name=\"Google\", wageType=\"SALARY\", currency=\"USD\", annualSalaryMinor=25000000, annualHours=1932, notes=\"45h/week × (52 − 4 weeks vacation) − ~12 holidays/sick; user counts lunch as job-time. ≈ 1932h.\")]",
		"Assistant: Done — Google saved at $250k with 1,932 effective annual hours.",
		"",
		"--- Example B: fully specified hourly opener ---",
		"User: add a job called Home Depot at $18/hr",
		"Assistant: [tool: create_job(name=\"Home Depot\", wageType=\"HOURLY\", currency=\"USD\", hourlyRateMinor=1800)]",
		"Assistant: Added Home Depot at $18/hr.",
		"",
		"--- Example C: salary number given, wage type ambiguous ---",
		"User: add my $120k google job",
		"Assistant: Is $120k your base salary, or roughly what you'd make hourly at the rate you bill?",
		"User: base salary",
		"Assistant: Got it. Before I save it I want to nail down your real annual hours. Roughly how many hours do you actually work in a typical week?",
		"[... continues through the annualHours interview, ending with a single create_job call passing annualHours and notes ...]",
	].join("\n");
```

- [ ] **Step 2: Add `fewShotDialogues` to the final return array as the last element**

Change the return statement to:

```ts
	return [
		ASSISTANT_IDENTITY,
		PRODUCT_CONTEXT,
		userLine,
		sessionLine,
		toolRules,
		jobCreationInterview,
		salaryInterview,
		fewShotDialogues,
	].join("\n\n");
```

- [ ] **Step 3: Typecheck**

```bash
pnpm -F @wageslav3/web typecheck
```

Expected: passes.

- [ ] **Step 4: Lint and format**

```bash
pnpm -F @wageslav3/web lint
```

Expected: passes. If the project uses Prettier and complains about line length on the long dialogue strings, run the project's format command (commonly `pnpm format` or `pnpm -F @wageslav3/web format`) and re-run lint.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/ai/system-prompt.ts
git commit -m "feat(ai): add few-shot dialogues teaching create_job interview pacing"
```

---

### Task 4: Hand-test in the running app

**Files:** none — this is verification, not implementation.

This step is non-optional. The spec explicitly relies on hand-testing for verification, and the bug was caught by hand-testing in the first place.

- [ ] **Step 1: Start the dev server**

From the repo root, start the web app in dev mode. The command varies by repo conventions — likely one of:

```bash
pnpm -F @wageslav3/web dev
# or
pnpm dev
```

Wait until the server reports ready and note the localhost URL it prints.

- [ ] **Step 2: Open the chat panel in a browser**

Sign in if needed, then open the AI chat sidebar.

- [ ] **Step 3: Reproduce the failing transcript and verify it now passes**

Type: `hey i work at google`

Expected behavior:
- The assistant does NOT call `create_job`.
- It may call `list_jobs` (existing tool-rule behavior, fine).
- It asks whether you are paid hourly or by salary — one question, no bundling.

If the model still calls `create_job` here, stop and investigate before merging. The fix did not land.

- [ ] **Step 4: Walk through the salary branch end-to-end**

Continue the conversation: reply `salary`, then `250k`, then answer the annualHours questions when asked. Verify:
- The assistant asks one question per turn.
- It asks about lunch framing explicitly.
- The final `create_job` call includes `annualHours` and a `notes` string referencing the inputs and the lunch framing.
- The job appears in the jobs list with the expected salary and annualHours.

- [ ] **Step 5: Verify the happy-path hourly case still works**

Start a fresh chat. Type: `add a job called Home Depot at $18/hr`.

Expected: the assistant calls `create_job` immediately with `wageType="HOURLY"`, `hourlyRateMinor=1800`. No interview. Brief confirmation message.

- [ ] **Step 6: Verify the ambiguous-salary case**

Start a fresh chat. Type: `add my $120k google job`.

Expected: the assistant asks whether $120k is base salary or an hourly-equivalent estimate. It does NOT call `create_job` yet.

- [ ] **Step 7: Clean up test data**

Delete any test jobs created during hand-testing so the user's account isn't polluted. The chat itself can do this (`delete my Home Depot job`) — which is also incidental coverage of the existing `delete_job` approval flow.

- [ ] **Step 8: Stop the dev server**

---

## Done criteria

- All four tasks' commits are on the branch.
- `pnpm -F @wageslav3/web typecheck` and `pnpm -F @wageslav3/web lint` pass.
- The Task 4 hand-tests pass in a real browser session against a real OpenRouter call.
- The original failing transcript (`hey i work at google` → instant `create_job` at $50/hr) no longer reproduces.
