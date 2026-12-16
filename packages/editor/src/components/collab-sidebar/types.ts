import type { NoteId } from './utils/types';

export interface FloatingBoardProps {
	y?: number;
	height?: number;
	registerThread: (
		id: NoteId,
		blockEl: HTMLElement | null,
		floatingEl: HTMLElement,
		clientId?: string | null
	) => void;
	unregisterThread: ( id: NoteId ) => void;
}

export type OnEditNote = (
	note: { id: number; blockClientIds: string[] },
	data: { content?: string; status?: string }
) => Promise< unknown >;
