import { useCallback, useEffect, useRef, useState } from "react";

import { TRANSCRIBE_MAX_SECONDS } from "~/lib/ai/constants";

export type RecorderState =
	| "idle"
	| "requesting"
	| "recording"
	| "stopping"
	| "uploading"
	| "error";

export type RecorderError =
	| { kind: "permission" }
	| { kind: "no-device" }
	| { kind: "limit"; message: string }
	| { kind: "network"; message: string }
	| { kind: "unknown"; message: string };

type Args = {
	onTranscribed: (text: string) => void;
	transcribe: (blob: Blob, signal: AbortSignal) => Promise<string>;
};

function pickMimeType(): string | undefined {
	if (typeof MediaRecorder === "undefined") return undefined;
	const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];
	for (const c of candidates) {
		if (MediaRecorder.isTypeSupported(c)) return c;
	}
	return undefined;
}

export function useVoiceRecorder({ onTranscribed, transcribe }: Args) {
	const [state, setState] = useState<RecorderState>("idle");
	const [error, setError] = useState<RecorderError | null>(null);
	const [elapsedMs, setElapsedMs] = useState(0);
	const [stream, setStream] = useState<MediaStream | null>(null);

	const recorderRef = useRef<MediaRecorder | null>(null);
	const chunksRef = useRef<Blob[]>([]);
	const streamRef = useRef<MediaStream | null>(null);
	const startedAtRef = useRef<number>(0);
	const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
	const autoStopRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const uploadAbortRef = useRef<AbortController | null>(null);
	const cancelledRef = useRef(false);

	const cleanup = useCallback(() => {
		if (tickRef.current) {
			clearInterval(tickRef.current);
			tickRef.current = null;
		}
		if (autoStopRef.current) {
			clearTimeout(autoStopRef.current);
			autoStopRef.current = null;
		}
		if (streamRef.current) {
			streamRef.current.getTracks().forEach((t) => t.stop());
			streamRef.current = null;
		}
		setStream(null);
		recorderRef.current = null;
		chunksRef.current = [];
	}, []);

	useEffect(() => cleanup, [cleanup]);

	const start = useCallback(async () => {
		if (state !== "idle" && state !== "error") return;
		setError(null);
		setState("requesting");
		cancelledRef.current = false;

		let mediaStream: MediaStream;
		try {
			mediaStream = await navigator.mediaDevices.getUserMedia({
				audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
			});
		} catch (err) {
			const name = err instanceof Error ? err.name : "";
			if (name === "NotAllowedError" || name === "SecurityError") {
				setError({ kind: "permission" });
			} else if (name === "NotFoundError" || name === "OverconstrainedError") {
				setError({ kind: "no-device" });
			} else {
				setError({
					kind: "unknown",
					message: err instanceof Error ? err.message : "Microphone unavailable.",
				});
			}
			setState("error");
			return;
		}

		streamRef.current = mediaStream;
		setStream(mediaStream);
		chunksRef.current = [];

		const mimeType = pickMimeType();
		let recorder: MediaRecorder;
		try {
			recorder = mimeType
				? new MediaRecorder(mediaStream, { mimeType })
				: new MediaRecorder(mediaStream);
		} catch (err) {
			cleanup();
			setError({
				kind: "unknown",
				message: err instanceof Error ? err.message : "Recorder unavailable.",
			});
			setState("error");
			return;
		}
		recorderRef.current = recorder;

		recorder.ondataavailable = (e) => {
			if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
		};
		recorder.onstop = async () => {
			const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
			cleanup();
			if (cancelledRef.current || blob.size === 0) {
				setState("idle");
				return;
			}
			setState("uploading");
			const abort = new AbortController();
			uploadAbortRef.current = abort;
			try {
				const text = await transcribe(blob, abort.signal);
				if (cancelledRef.current) {
					setState("idle");
					return;
				}
				onTranscribed(text);
				setState("idle");
			} catch (err) {
				if (cancelledRef.current) {
					setState("idle");
					return;
				}
				if (err instanceof Error && err.name === "AbortError") {
					setState("idle");
					return;
				}
				const isLimit =
					err instanceof Error && (err as Error & { code?: string }).code === "AI_USAGE_LIMIT";
				setError(
					isLimit
						? { kind: "limit", message: err.message }
						: {
								kind: "network",
								message: err instanceof Error ? err.message : "Upload failed.",
							},
				);
				setState("error");
			} finally {
				uploadAbortRef.current = null;
			}
		};

		startedAtRef.current = performance.now();
		setElapsedMs(0);
		recorder.start();
		setState("recording");
		tickRef.current = setInterval(() => {
			setElapsedMs(performance.now() - startedAtRef.current);
		}, 100);
		autoStopRef.current = setTimeout(() => {
			if (recorderRef.current && recorderRef.current.state === "recording") {
				setState("stopping");
				recorderRef.current.stop();
			}
		}, TRANSCRIBE_MAX_SECONDS * 1000);
	}, [cleanup, onTranscribed, state, transcribe]);

	const stop = useCallback(() => {
		const r = recorderRef.current;
		if (!r || r.state !== "recording") return;
		setState("stopping");
		r.stop();
	}, []);

	const cancel = useCallback(() => {
		cancelledRef.current = true;
		const r = recorderRef.current;
		if (r && r.state === "recording") {
			r.stop();
		}
		if (uploadAbortRef.current) {
			uploadAbortRef.current.abort();
			uploadAbortRef.current = null;
		}
		cleanup();
		setState("idle");
		setError(null);
	}, [cleanup]);

	const reset = useCallback(() => {
		setError(null);
		setState("idle");
	}, []);

	return {
		state,
		error,
		elapsedMs,
		stream,
		start,
		stop,
		cancel,
		reset,
		maxSeconds: TRANSCRIBE_MAX_SECONDS,
	};
}
