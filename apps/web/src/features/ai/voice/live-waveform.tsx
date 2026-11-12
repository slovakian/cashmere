import { useEffect, useRef } from "react";

import { cn } from "@wagesav3/ui/lib/utils";

interface Props {
	/** Active mic stream — when null, the waveform fades out. */
	stream: MediaStream | null;
	/** Show the processing/sine-wave animation instead of mic data (used during upload). */
	processing?: boolean;
	className?: string;
	height?: number;
	barWidth?: number;
	barGap?: number;
	barRadius?: number;
	sensitivity?: number;
	fadeEdges?: boolean;
}

export function LiveWaveform({
	stream,
	processing = false,
	className,
	height = 28,
	barWidth = 2,
	barGap = 2,
	barRadius = 1,
	sensitivity = 1.5,
	fadeEdges = true,
}: Props) {
	const containerRef = useRef<HTMLDivElement>(null);
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const audioCtxRef = useRef<AudioContext | null>(null);
	const analyserRef = useRef<AnalyserNode | null>(null);
	const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
	const barsRef = useRef<number[]>([]);
	const rafRef = useRef<number | null>(null);
	const processingStartRef = useRef<number>(0);

	// Resize canvas to container.
	useEffect(() => {
		const canvas = canvasRef.current;
		const container = containerRef.current;

		if (!canvas || !container) {
			return;
		}

		const ro = new ResizeObserver(() => {
			const r = container.getBoundingClientRect();
			const dpr = window.devicePixelRatio || 1;
			canvas.width = r.width * dpr;
			canvas.height = r.height * dpr;
			canvas.style.width = `${r.width}px`;
			canvas.style.height = `${r.height}px`;
			const ctx = canvas.getContext("2d");

			if (ctx) {
				ctx.scale(dpr, dpr);
			}
		});

		ro.observe(container);

		return () => {
			ro.disconnect();
		};
	}, []);

	// Hook up / tear down the analyser when the stream changes.
	useEffect(() => {
		if (!stream) {
			sourceRef.current?.disconnect();
			sourceRef.current = null;
			analyserRef.current = null;

			if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
				void audioCtxRef.current.close().catch(() => {});
			}

			audioCtxRef.current = null;

			return;
		}

		type WindowWithWebkit = Window & {
			webkitAudioContext?: typeof AudioContext;
		};

		// SAFETY: Safari exposes the same ctor under webkitAudioContext when AudioContext is missing.
		const webkitCtx = (window as WindowWithWebkit).webkitAudioContext;
		const AC = window.AudioContext ?? webkitCtx;

		const ctx = new AC();
		const analyser = ctx.createAnalyser();
		analyser.fftSize = 256;
		analyser.smoothingTimeConstant = 0.8;
		const source = ctx.createMediaStreamSource(stream);
		source.connect(analyser);
		audioCtxRef.current = ctx;
		analyserRef.current = analyser;
		sourceRef.current = source;

		return () => {
			source.disconnect();

			if (ctx.state !== "closed") {
				void ctx.close().catch(() => {});
			}
		};
	}, [stream]);

	// Draw loop.
	useEffect(() => {
		const canvas = canvasRef.current;
		const container = containerRef.current;

		if (!canvas || !container) {
			return;
		}

		const ctx2d = canvas.getContext("2d");

		if (!ctx2d) {
			return;
		}

		processingStartRef.current = performance.now();

		const tick = () => {
			const rect = container.getBoundingClientRect();
			const step = barWidth + barGap;
			const barCount = Math.max(1, Math.floor(rect.width / step));

			let data: number[];

			if (stream && analyserRef.current) {
				const buf = new Uint8Array(analyserRef.current.frequencyBinCount);
				analyserRef.current.getByteFrequencyData(buf);
				const startFreq = Math.floor(buf.length * 0.05);
				const endFreq = Math.floor(buf.length * 0.4);
				const slice = buf.slice(startFreq, endFreq);
				const half = Math.floor(barCount / 2);
				const out: number[] = [];

				for (let i = half - 1; i >= 0; i--) {
					const idx = Math.floor((i / Math.max(half, 1)) * slice.length);
					out.push(
						Math.max(0.05, Math.min(1, ((slice[idx] ?? 0) / 255) * sensitivity))
					);
				}

				for (let i = 0; i < barCount - half; i++) {
					const idx = Math.floor(
						(i / Math.max(barCount - half, 1)) * slice.length
					);

					out.push(
						Math.max(0.05, Math.min(1, ((slice[idx] ?? 0) / 255) * sensitivity))
					);
				}

				data = out;
				barsRef.current = out;
			} else if (processing) {
				const t = (performance.now() - processingStartRef.current) / 1000;
				const half = barCount / 2;
				data = [];

				for (let i = 0; i < barCount; i++) {
					const np = (i - half) / Math.max(half, 1);
					const weight = 1 - Math.abs(np) * 0.4;

					const v =
						0.18 +
						(Math.sin(t * 2 + np * 3) * 0.22 +
							Math.sin(t * 1.1 - np * 2) * 0.18 +
							Math.cos(t * 2.6 + np) * 0.12);

					data.push(Math.max(0.05, Math.min(1, v * weight)));
				}

				barsRef.current = data;
			} else if (barsRef.current.length > 0) {
				data = barsRef.current.map((v) => v * 0.92);
				barsRef.current = data.every((v) => v < 0.06) ? [] : data;
			} else {
				data = [];
			}

			ctx2d.clearRect(0, 0, rect.width, rect.height);
			const centerY = rect.height / 2;
			const computed = getComputedStyle(canvas).color || "currentColor";

			for (let i = 0; i < data.length; i++) {
				const v = data[i] ?? 0.05;
				const x = i * step;
				const bh = Math.max(2, v * rect.height * 0.85);
				const y = centerY - bh / 2;
				ctx2d.fillStyle = computed;
				ctx2d.globalAlpha = 0.45 + v * 0.55;

				if (barRadius > 0) {
					ctx2d.beginPath();
					ctx2d.roundRect(x, y, barWidth, bh, barRadius);
					ctx2d.fill();
				} else {
					ctx2d.fillRect(x, y, barWidth, bh);
				}
			}

			ctx2d.globalAlpha = 1;

			if (fadeEdges && rect.width > 0) {
				const grad = ctx2d.createLinearGradient(0, 0, rect.width, 0);
				const pct = Math.min(0.25, 24 / rect.width);
				grad.addColorStop(0, "rgba(255,255,255,1)");
				grad.addColorStop(pct, "rgba(255,255,255,0)");
				grad.addColorStop(1 - pct, "rgba(255,255,255,0)");
				grad.addColorStop(1, "rgba(255,255,255,1)");
				ctx2d.globalCompositeOperation = "destination-out";
				ctx2d.fillStyle = grad;
				ctx2d.fillRect(0, 0, rect.width, rect.height);
				ctx2d.globalCompositeOperation = "source-over";
			}

			rafRef.current = requestAnimationFrame(tick);
		};

		rafRef.current = requestAnimationFrame(tick);

		return () => {
			if (rafRef.current) {
				cancelAnimationFrame(rafRef.current);
			}
		};
	}, [stream, processing, barWidth, barGap, barRadius, sensitivity, fadeEdges]);

	return (
		<div
			ref={containerRef}
			className={cn("text-primary relative h-full w-full", className)}
			style={{ height }}
			role="img"
			aria-label={
				stream
					? "Live audio waveform"
					: processing
						? "Processing audio"
						: "Idle"
			}
		>
			<canvas ref={canvasRef} className="block h-full w-full" aria-hidden />
		</div>
	);
}
