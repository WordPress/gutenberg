import { describe, expect, it } from 'vitest';
import { getUnseenNoteIds } from '../utils/unseen';
import type { NoteActivity } from '../utils/unseen';

const ME = 7;
const SOMEONE_ELSE = 9;

function makeNote(
	id: number,
	{
		author = SOMEONE_ELSE,
		seen = false,
		replies = [],
	}: { author?: number; seen?: boolean; replies?: NoteActivity[] } = {}
): NoteActivity {
	return { id, author, seen, reply: replies };
}

describe( 'getUnseenNoteIds', () => {
	it( 'returns the unseen notes and replies by other users', () => {
		const threads = [
			makeNote( 1 ),
			makeNote( 2, { seen: true } ),
			makeNote( 3, {
				author: ME,
				replies: [ makeNote( 4 ), makeNote( 5, { seen: true } ) ],
			} ),
			makeNote( 6, { seen: true, replies: [ makeNote( 7 ) ] } ),
		];

		expect( getUnseenNoteIds( threads, ME ) ).toEqual( [ 1, 4, 7 ] );
	} );

	it( 'never counts the current user’s own notes', () => {
		const threads = [
			makeNote( 1, {
				author: ME,
				replies: [ makeNote( 2, { author: ME } ) ],
			} ),
		];

		expect( getUnseenNoteIds( threads, ME ) ).toEqual( [] );
	} );

	it( 'counts nothing where seen notes are not tracked', () => {
		const threads: NoteActivity[] = [
			{
				id: 1,
				author: SOMEONE_ELSE,
				reply: [ { id: 2, author: SOMEONE_ELSE } ],
			},
		];

		expect( getUnseenNoteIds( threads, ME ) ).toEqual( [] );
	} );

	it( 'counts nothing without a current user', () => {
		expect( getUnseenNoteIds( [ makeNote( 1 ) ] ) ).toEqual( [] );
	} );
} );
