# AI Chat — Interview Before `create_job`

## Problem

The in-app AI chat is failing to grill users before creating a job. Observed
transcript:

> **user:** hey i work at google
> **wageslav3:** ✓ Read jobs — Hi Jason, it looks like you don't have any jobs
> listed yet. Would you like to add your job at Google?
> **user:** yes!
> **wageslav3:** ✓ Created job — Great! I've added your job at Google.

The job was silently created as `HOURLY` at `$50/hr`. The user never stated a
wage type, a rate, or a salary. Every numeric and categorical field on the
resulting row was invented by the model.

The existing system prompt has a detailed **salary interview** section that
tells the model to ask about lunch, vacation, and holidays before persisting
`annualHours`. That apparatus never fires here, because:

1. There is no generic "interview before creating a job" rule. The salary
   interview is gated on the model first deciding the job is `SALARY`.
2. The HOURLY branch of the prompt explicitly says _"do NOT proactively
   interview — those users already have a number."_ So once the model
   unilaterally chooses HOURLY, the interview is bypassed by design.
3. The prompt has no rule against inventing numeric fields, and no few-shot
   examples demonstrating the desired multi-turn pacing.

## Goals

- The model must not call `create_job` until the user has explicitly stated
  (a) the job name, (b) wage type (hourly or salary), and (c) the hourly rate
  or annual salary.
- For SALARY jobs, the existing `annualHours` interview still happens — but
  only after the three prerequisites above are established.
- Behavior is shaped through the system prompt and few-shot examples. No new
  tools, no `needsApproval` gate on `create_job`, no schema changes.

## Non-goals

- Changing the `create_session`, `update_job`, or any other tool's behavior.
- Adding approval cards to `create_job`. Approval cards become friction users
  click through; a conversational grill is the chosen UX.
- Changing the OpenRouter model or adapter.
- Server-side validation that "the user said this number." Not enforceable.

## Approach

Edit `apps/web/src/lib/ai/system-prompt.ts` only. Two changes:

1. **Restructure** the prompt so a new _Job creation — interview before
   persisting_ section sits above the existing salary section.
2. **Add few-shot dialogues** at the end of the prompt demonstrating the
   desired pacing (one question per assistant turn, no invented fields).

No other files change. No tests are added — this is prompt-shaping work whose
correctness is validated by hand-testing the chat.

## Design

### Prompt section ordering (new)

`buildChatSystemPrompt` assembles these sections in this order:

1. `ASSISTANT_IDENTITY` — unchanged
2. `PRODUCT_CONTEXT` — unchanged
3. `userLine` — unchanged
4. `sessionLine` — unchanged
5. `toolRules` — unchanged
6. **NEW: `jobCreationInterview`** — generic pre-creation rule
7. `salaryInterview` — kept, but trimmed (preamble redundant after #6)
8. **NEW: `fewShotDialogues`** — three worked dialogues

### Section 6 — `jobCreationInterview` (new)

Content (final wording may be refined during implementation):

```
## Job creation: interview before persisting

Before calling create_job you must have heard, in the user's own words:
- The job name (e.g. "Google", "Home Depot").
- Whether they are paid hourly or by salary.
- The hourly rate (for HOURLY) or the annual salary (for SALARY).

Never invent numeric or categorical fields. If any of the three is missing,
ask — one short question per turn. Do not bundle questions.

Casual openers like "I work at google" give you only the name. Do not infer
the wage type from the employer. Ask.

Confirm wage type explicitly even when the number is given. "I make $120k at
Google" tells you the number but not whether that's base salary or an hourly-
equivalent estimate. Ask.

Only call create_job after all three are confirmed. For SALARY, the
annualHours interview (next section) happens between "annual salary
confirmed" and the create_job call.
```

### Section 7 — `salaryInterview` (trimmed)

The current section opens with: _"For SALARY jobs the effective hourly rate
is annualSalaryMinor / annualHours. Users almost never know their real
annualHours…"_ — this preamble is now redundant because section 6 already
establishes the gate.

Trim to: assume `wageType=SALARY` and `annualSalaryMinor` are already
established. Keep the canonical questions, the lunch-framing rule, the
plausible-range guidance, the notes-coupling rule, and the revising-
existing-assumptions paragraph. Drop the opening preamble and the closing
HOURLY-only paragraph (now covered by section 6).

### Section 8 — `fewShotDialogues` (new)

Three dialogues, wrapped in a delimiter that makes clear they are examples,
not conversation history. Suggested delimiter:

```
## Example dialogues

The following are illustrative exchanges, not real conversation history.
They demonstrate the expected pacing and the rules above.

--- Example A: underspecified opener ---
User: hey i work at google
Assistant: Nice — let's get Google added. Quick first: are you paid hourly
  or on a salary?
User: salary
Assistant: Got it. What's your base annual salary?
User: 250k
Assistant: $250k — confirmed. Before I save it I want to figure out your
  real annual hours so the effective hourly rate is honest. Roughly how
  many hours do you actually work in a typical week?
User: 45 usually
Assistant: Lunch breaks during that time — do you want to count them as
  job-time (your life is committed even if you're not working) or not?
User: count them
Assistant: How many weeks of vacation per year?
User: 4
Assistant: Roughly how many paid holidays and sick days in a year?
User: maybe 12
Assistant: Any unpaid time off you expect this year?
User: nope
Assistant: [tool: create_job(name="Google", wageType="SALARY",
  currency="USD", annualSalaryMinor=25000000, annualHours=1932,
  notes="45h/week × (52 − 4 weeks vacation) − ~12 holidays/sick;
  user counts lunch as job-time. ≈ 1932h.")]
Assistant: Done — Google saved at $250k with 1,932 effective annual hours.

--- Example B: fully specified hourly opener ---
User: add a job called Home Depot at $18/hr
Assistant: [tool: create_job(name="Home Depot", wageType="HOURLY",
  currency="USD", hourlyRateMinor=1800)]
Assistant: Added Home Depot at $18/hr.

--- Example C: salary number given, wage type ambiguous ---
User: add my $120k google job
Assistant: Is $120k your base salary, or roughly what you'd make hourly at
  the rate you bill?
User: base salary
Assistant: Got it. Before I save it I want to nail down your real annual
  hours. Roughly how many hours do you actually work in a typical week?
[... continues through the annualHours interview, ends with a single
create_job call passing annualHours and notes ...]
```

Notes on the dialogue script:

- **One question per assistant turn.** The whole point of the few-shots is
  to teach pacing; bundling questions defeats that.
- **Tool calls rendered as `[tool: create_job(...)]`** markers, not real
  JSON. The schema lives in the tool definition; the example is teaching
  _when_ to call, not how to serialize arguments.
- **Dialogue C is truncated** with an ellipsis after the first salary-
  interview question. The full interview is already demonstrated in
  Dialogue A; repeating it in C adds tokens without adding signal.
- Currency default `"USD"` in the example tool calls is illustrative; the
  real model is expected to use whatever currency the user implies or ask
  if ambiguous (existing behavior, no change).

## Risks and considerations

- **Prompt size growth.** Estimated +600-900 tokens. OpenRouter prompt
  caching makes the marginal per-request cost cheap once the prompt
  stabilizes; the absolute cap on the system prompt is well under the
  context window. Acceptable.
- **Model variability.** Different OpenRouter models (especially smaller
  ones) respond to few-shots differently. The dialogues are written to be
  unambiguous and short, which is what cheaper models can follow. If a
  specific model still misbehaves, that's a model selection issue, not a
  prompt issue.
- **Drift over time.** As we add tools or change tool descriptions, the
  dialogues will eventually go stale. Mitigated by keeping them short and
  in one file. A future cleanup can re-record dialogues if the tool
  surface changes meaningfully.
- **No automated verification.** This is behavior-shaping; the verification
  is hand-testing in the chat panel. There is no unit test that can
  meaningfully assert "the model asks the right question." A regression
  here would be caught by the same hand-test that motivated this design.

## Out of scope (deliberately)

- A `confirm_job_inputs` preflight tool. Considered and rejected — if the
  model is willing to invent `$50/hr`, it will happily mis-fill a
  preflight tool too. Brittle.
- Server-side enforcement of "the user said this number." Not possible
  without modeling conversation state on the server, which is over-
  engineering for this fix.
- Touching `create_session`, `update_job`, or other tools. Those have
  their own correctness stories and are not part of the reported bug.
