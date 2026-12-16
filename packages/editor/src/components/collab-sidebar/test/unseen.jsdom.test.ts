import { describe, expect, it } from 'vitest';
import {
	getNotesSeenUpTo,
	getUnseenNoteIds,
	setNotesLastSeen,
} from '../utils/unseen';
import type { NoteActivity } from '../utils/unseen';

const ME = 7;
const SOMEONE_ELSE = 9;

// Day of August 2026 to a `date_gmt`.
const day = ( date: number ) => `2026-08-0${ date }T10:00:00`;

function makeThread(
	id: number,
	date: number,
	{
		author = SOMEONE_ELSE,
		replies = [],
	}: { author?: number; replies?: NoteActivity[] } = {}
): NoteActivity {
	return { id, author, date_gmt: day( date ), reply: replies };
}

describe( 'getUnseenNoteIds', () => {
	const threads = [
		makeThread( 1, 1 ),
		makeThread( 2, 1, { author: ME, replies: [ makeThread( 3, 3 ) ] } ),
		makeThread( 4, 4, { author: ME } ),
	];

	it( 'returns the notes and replies from others after the last seen time', () => {
		expect( getUnseenNoteIds( threads, undefined, ME ) ).toEqual( [
			1, 3,
		] );
		expect( getUnseenNoteIds( threads, day( 2 ), ME ) ).toEqual( [ 3 ] );
		expect( getUnseenNoteIds( threads, day( 3 ), ME ) ).toEqual( [] );
	} );

	it( 'returns nothing while the current user is unknown', () => {
		expect( getUnseenNoteIds( threads, undefined, undefined ) ).toEqual(
			[]
		);
	} );
} );

describe( 'getNotesSeenUpTo', () => {
	const threads = [
		makeThread( 1, 2 ),
		makeThread( 2, 1, { replies: [ makeThread( 3, 3 ) ] } ),
		makeThread( 4, 4, { author: ME } ),
	];

	it( 'returns the newest activity when no thread is unread', () => {
		expect( getNotesSeenUpTo( threads ) ).toBe( day( 4 ) );
	} );

	it( 'stops short of the oldest unread note', () => {
		expect( getNotesSeenUpTo( threads, new Set( [ 1 ] ) ) ).toBe(
			day( 1 )
		);
		// The thread's first note was already seen, its reply was not.
		expect( getNotesSeenUpTo( threads, new Set( [ 3 ] ), day( 2 ) ) ).toBe(
			day( 2 )
		);
	} );

	it( 'ignores an unread note that "last seen" already passed', () => {
		expect( getNotesSeenUpTo( threads, new Set( [ 1 ] ), day( 2 ) ) ).toBe(
			day( 4 )
		);
	} );

	it( 'returns nothing when no activity predates the unread note', () => {
		expect(
			getNotesSeenUpTo( threads, new Set( [ 2, 3 ] ) )
		).toBeUndefined();
	} );
} );

describe( 'setNotesLastSeen', () => {
	it( 'adds or overwrites an entry without mutating the existing map', () => {
		const existing = { 10: day( 1 ) };
		expect( setNotesLastSeen( existing, 11, day( 2 ), 5 ) ).toEqual( {
			10: day( 1 ),
			11: day( 2 ),
		} );
		expect( setNotesLastSeen( existing, 10, day( 9 ), 5 ) ).toEqual( {
			10: day( 9 ),
		} );
		expect( existing ).toEqual( { 10: day( 1 ) } );
	} );

	it( 'drops the least recently seen posts past the limit', () => {
		expect(
			setNotesLastSeen(
				{ 1: day( 1 ), 2: day( 2 ), 3: day( 3 ) },
				4,
				day( 4 ),
				2
			)
		).toEqual( { 3: day( 3 ), 4: day( 4 ) } );
	} );
} );
