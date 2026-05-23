# Voice-to-text in the AI chat sidebar

## Goal

Let users dictate chat messages instead of typing. Click a mic in the chat input → see a live waveform while talking → click stop → transcribed text lands in the textarea for review → user presses send as normal.

Server-side ASR via OpenRouter (`qwen/qwen3-asr-flash-2026-02-10`). Audio is transcribed and discarded — no audio persistence, no audio rendering in chat history.

## Non-goals

- Streaming/partial transcripts. Single round-trip after recording stops.
- Auto-send after transcribe. Text always lands in the textarea first.
- Audio playback in chat history.
- Mobile/touch-specific gestures (push-to-talk). Click-toggle only.
- A separate ASR quota. Reuses the existing token budget via weighted pricing.

## Architecture

```
ChatPanel
  ├─ MediaRecorder ─── webm/opus blob (≤60s, ≤25 MB)
  ├─ Web Audio AnalyserNode ─── live waveform (canvas)
  └─ POST /api/ai/transcribe (multipart)
         ↓
    Worker route (session-gated)
      1. assertAiUsageAllowed(userId)
      2. POST OpenRouter /chat/completions
           model: qwen/qwen3-asr-flash-2026-02-10
           messages: [{ role: "user", content: [
             { type: "input_audio", input_audio: { data: <b64>, format: "webm" } },
             { type: "text", text: "Transcribe this audio verbatim. Output only the transcription." }
           ]}]
      3. recordAiUsage({ model, usage, ... })  ← weighted
      4. return { text }
```

The OpenRouter API key never leaves the Worker. Same rule as `apps/web/src/lib/ai/AGENTS.md` #1.

## UX flow

**Idle** — chat input shows textarea + mic button + send button (sidebar widened from 20rem → 24rem to accommodate without crowding).

```
[ textarea: Ask me to log a shift...      ] [mic][send]
```

**Recording** — textarea is replaced by a recording row: red dot, elapsed timer, live waveform, cancel + stop buttons. Mic button hidden.

```
[ ●  0:04  ~~~~~~waveform~~~~~~~~~  ][cancel][stop]
```

**Uploading** — same row, waveform switches to the "processing" animation (sine-wave fallback), cancel still works (aborts in-flight request).

**Done** — transcribed text inserted into the textarea (appended if user already typed something). Returns to idle. User edits or sends.

**Errors** (toast + return to idle):

| Case                        | Toast                                                            |
| --------------------------- | ---------------------------------------------------------------- |
| Permission denied           | "Microphone access denied."                                      |
| No mic device               | "No microphone found."                                           |
| 429 limit reached           | Existing `AI_USAGE_LIMIT` handler (usage meter refresh + toast). |
| OpenRouter failure          | "Couldn't transcribe — try again."                               |
| Empty result (silent audio) | "No speech detected."                                            |

## Wallet protection — model pricing

Different models cost different amounts. The current usage system tracks raw tokens with a 100k/day limit, which assumes one cheap model. Adding ASR + future model swaps would break that assumption.

**Solution: per-model weight multiplier.** Store relative cost weights in code; `recordAiUsage` multiplies before incrementing the daily counter.

```ts
// apps/web/src/lib/ai/usage/model-pricing.ts
export const MODEL_WEIGHTS = {
	"mistralai/mistral-nemo": 1.0, // baseline chat
	"qwen/qwen3-asr-flash-2026-02-10": 2.0, // ASR — conservative
} as const;
export const DEFAULT_WEIGHT = 2.0; // unknown → assume expensive
```

**Why weights, not USD-cents:**

- No schema migration. Existing `AiChatUsageDaily.totalTokens` becomes "weighted tokens"; `AiChatUsageEvent` still stores raw tokens for accuracy.
- One file to edit when swapping models.
- Forward-compatible: if/when we move to dollar limits, weights become `$/Mtok` ratios.

**Layered wallet guards:**

1. `assertAiUsageAllowed` (per-user daily, weighted)
2. 60s hard recording cap + 25 MB upload max
3. Server-only API key, session-gated route

**Cost reality check** (2026-05): qwen3-asr-flash is ~$0.000035/sec, so a 60s call ≈ $0.002. Weight 2.0 on a 100k-token budget = ~50k "real" ASR tokens/day worst case — wallet-safe.

## Files

### New

| Path                                                   | Purpose                                                                                                                                                      |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/web/src/features/ai/voice/use-voice-recorder.ts` | Hook: `MediaRecorder` lifecycle (`idle \| requesting \| recording \| stopping \| uploading \| error`), 60s hard cap, exposes `MediaStream` for the analyser. |
| `apps/web/src/features/ai/voice/live-waveform.tsx`     | Canvas + AnalyserNode visualizer. Adapted from the shadcn snippet; static mode only; mono/`text-primary` colors; receives `MediaStream` as a prop.           |
| `apps/web/src/features/ai/voice/voice-input-row.tsx`   | The recording-state UI (timer, waveform, cancel, stop).                                                                                                      |
| `apps/web/src/features/ai/voice/transcribe.ts`         | Client wrapper: `transcribeAudio(blob, signal): Promise<string>`.                                                                                            |
| `apps/web/src/routes/api/ai/transcribe.ts`             | `POST /api/ai/transcribe`. Session check → usage check → forward to OpenRouter → record usage → `{ text }`.                                                  |
| `apps/web/src/lib/ai/transcribe.ts`                    | Server helper: `transcribeWithOpenRouter(blob, model) → { text, usage }`.                                                                                    |
| `apps/web/src/lib/ai/usage/model-pricing.ts`           | `MODEL_WEIGHTS`, `DEFAULT_WEIGHT`, `weightFor(model)`.                                                                                                       |

### Modified

| Path                                        | Change                                                                                                                                              |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/features/ai/chat-panel.tsx`   | Add mic button to `InputGroupAddon`; conditionally render `VoiceInputRow` in place of textarea when recording; merge transcript into `input` state. |
| `apps/web/src/routes/_main/route.tsx`       | Sidebar `20rem → 24rem` in grid template + matching divider offset.                                                                                 |
| `apps/web/src/lib/ai/usage/record-usage.ts` | Multiply `usage.*` by `weightFor(model)` before incrementing `AiChatUsageDaily`. Keep raw values on `AiChatUsageEvent`.                             |
| `apps/web/src/lib/ai/constants.ts`          | Add `OPENROUTER_TRANSCRIBE_MODEL`.                                                                                                                  |
| `apps/web/src/lib/ai/AGENTS.md`             | New "Pricing model" + "Swapping models" + "Transcription" sections.                                                                                 |

## API contract

**`POST /api/ai/transcribe`**

- Headers: cookie (Better Auth session). `Content-Type: multipart/form-data`.
- Body: `audio` field, a webm/opus blob (≤25 MB, ≤60s of audio).
- Responses:
  - `200 { "text": "..." }` — success.
  - `400` — missing/invalid audio.
  - `401` — no session.
  - `429 { code: "AI_USAGE_LIMIT", message, summary }` — same shape as `/api/ai/chat`.
  - `502` — OpenRouter failure.

## Documentation updates (`apps/web/src/lib/ai/AGENTS.md`)

New sections:

1. **Pricing model** — explains weighted tokens, how the multiplier maps to dollar cost, why 100k weighted/day.
2. **Swapping models** — bumping `OPENROUTER_DEFAULT_MODEL` or `OPENROUTER_TRANSCRIBE_MODEL` requires adding/updating the entry in `model-pricing.ts`. Round up when unsure.
3. **Transcription** — endpoint, model, audio constraints (≤60s, ≤25 MB, webm/opus), where the route lives.
4. **When to migrate to USD-cents** — triggers: ≥4 active models, OR product wants explicit "$5/day" billing, OR weight-based budget becomes confusing.

## Testing

- **Unit:** `model-pricing.weightFor` (known model, unknown fallback). `record-usage` (verifies daily increment uses weighted total, event row stores raw).
- **Integration:** `/api/ai/transcribe` with mocked OpenRouter — verifies auth gate, usage gate, weighted recording, error shapes.
- **Manual checklist** (in spec, run before merge):
  - First record asks for mic permission; deny path shows toast and resets.
  - Record 5s → waveform animates → stop → text appears in textarea.
  - Record past 60s → auto-stops, transcribes.
  - Click cancel mid-record → no upload, returns to idle.
  - Click cancel mid-upload → request aborts, returns to idle.
  - Trigger `AI_USAGE_LIMIT` (set limit low locally) → toast + usage meter refresh.
  - Sidebar at 24rem doesn't break the main column on a 1280-wide viewport.

## Out of scope / future

- Streaming transcripts (would require WebSocket + a streaming-capable ASR model).
- Multi-language hinting (Qwen handles auto-detect well enough for now).
- Mobile push-to-talk gesture.
- Storing audio for later playback in chat history.
- Replacing weights with true USD-cents (do this when the trigger conditions above hit).
