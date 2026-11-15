import { useEffect } from "react";

import { DemoChatView } from "./demo-chat-view";
import { useDemoPlayback } from "./use-demo-playback";

interface DemoChatClientProps {
	onSkip: () => void;
	onActivity?: () => void;
}

/** Client-only demo playback — mount inside `<ClientOnly>`. */
export function DemoChatClient({ onSkip, onActivity }: DemoChatClientProps) {
	const demo = useDemoPlayback({ enabled: true });

	useEffect(() => {
		onActivity?.();
	}, [demo.messages, demo.thinking, onActivity]);

	return (
		<DemoChatView
			messages={demo.messages}
			thinking={demo.thinking}
			onSkip={onSkip}
		/>
	);
}

export function DemoChatFallback() {
	return (
		<div className="flex flex-col gap-3">
			<div className="text-muted-foreground flex items-center gap-2 font-mono text-[10px] tracking-widest uppercase">
				<span className="bg-primary relative inline-flex size-1.5 rounded-full" />
				seneca // online
			</div>
		</div>
	);
}
