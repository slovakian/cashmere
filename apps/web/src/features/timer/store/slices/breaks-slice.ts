import type {
	BreaksSlice,
	TimerPersistence,
	TimerSliceCreator,
} from "../types";

export function createBreaksSlice(
	persistence: TimerPersistence
): TimerSliceCreator<BreaksSlice> {
	return (set, get) => ({
		breaks: [],

		startBreak: async () => {
			const { session } = get();

			if (!session || session.endedAt !== null) {
				return;
			}

			if (get().breaks.some((b) => b.endedAt === null)) {
				return;
			}

			const startedAt = Date.now();
			const localId = `local-break-${startedAt}`;
			set((state) => ({
				breaks: [
					...state.breaks,
					{ id: localId, persisted: false, startedAt, endedAt: null },
				],
			}));

			if (!session.persisted) {
				return;
			}

			try {
				const persisted = await persistence.startBreak(session.id);

				if (persisted) {
					set((state) => ({
						breaks: state.breaks.map((b) =>
							b.id === localId
								? {
										id: persisted.id,
										persisted: true,
										startedAt: persisted.startedAt,
										endedAt: null,
									}
								: b
						),
					}));
				}
			} catch {
				// Keep the local break open; billable time stays correct locally.
			}
		},

		endBreak: async () => {
			const open = get().breaks.find((b) => b.endedAt === null);

			if (!open) {
				return;
			}

			const endedAt = Date.now();
			set((state) => ({
				breaks: state.breaks.map((b) =>
					b.id === open.id ? { ...b, endedAt } : b
				),
			}));

			if (!open.persisted) {
				return;
			}

			try {
				await persistence.endBreak(open.id);
			} catch {
				// Local state already reflects the resume; ignore network failure.
			}
		},
	});
}
