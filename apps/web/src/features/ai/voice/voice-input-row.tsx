import { Cancel01Icon, StopCircleIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Button } from "@wagesav3/ui/components/button";

import { LiveWaveform } from "./live-waveform";
import type { RecorderState } from "./use-voice-recorder";

interface Props {
	state: RecorderState;
	stream: MediaStream | null;
	elapsedMs: number;
	maxSeconds: number;
	onStop: () => void;
	onCancel: () => void;
}

function formatElapsed(ms: number): string {
	const total = Math.floor(ms / 1000);
	const m = Math.floor(total / 60);
	const s = total % 60;

	return `${m}:${s.toString().padStart(2, "0")}`;
}

export function VoiceInputRow({
	state,
	stream,
	elapsedMs,
	maxSeconds,
	onStop,
	onCancel,
}: Props) {
	const isRecording = state === "recording" || state === "stopping";
	const isUploading = state === "uploading";

	const label = isUploading
		? "transcribing"
		: isRecording
			? "recording"
			: "preparing";

	const remainingMs = Math.max(0, maxSeconds * 1000 - elapsedMs);
	const showRemaining = isRecording && remainingMs <= 10_000;

	return (
		<div
			className="flex w-full items-center gap-3 px-3 py-3 font-mono text-xs"
			role="region"
			aria-label="Voice recording"
		>
			<span
				className="text-primary inline-flex shrink-0 items-center gap-1.5 text-[10px] tracking-widest uppercase"
				aria-live="polite"
			>
				<span className="relative inline-flex size-1.5">
					{isRecording ? (
						<>
							<span className="bg-primary/60 absolute inline-flex size-full animate-ping rounded-full" />
							<span className="bg-primary relative inline-flex size-1.5 rounded-full" />
						</>
					) : (
						<span className="bg-muted-foreground relative inline-flex size-1.5 rounded-full" />
					)}
				</span>
				{label}
			</span>

			<span className="text-foreground tabular-nums">
				{formatElapsed(elapsedMs)}
			</span>

			<div className="min-w-0 flex-1">
				<LiveWaveform stream={stream} processing={isUploading} height={28} />
			</div>

			{showRemaining ? (
				<span className="text-muted-foreground shrink-0 text-[10px] tracking-wide tabular-nums">
					{Math.ceil(remainingMs / 1000)}s
				</span>
			) : null}

			<Button
				type="button"
				variant="ghost"
				size="icon-sm"
				onClick={onCancel}
				aria-label="Cancel recording"
				className="size-7 rounded-full"
			>
				<HugeiconsIcon icon={Cancel01Icon} />
			</Button>
			<Button
				type="button"
				variant="default"
				size="icon-sm"
				onClick={onStop}
				disabled={!isRecording}
				aria-label="Stop recording"
				className="bg-primary text-primary-foreground hover:bg-primary/90 size-7 rounded-full"
			>
				<HugeiconsIcon icon={StopCircleIcon} />
			</Button>
		</div>
	);
}
