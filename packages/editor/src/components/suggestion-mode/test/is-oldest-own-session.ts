import { describe, expect, it } from 'vitest';
import { isOldestOwnSession } from '../is-oldest-own-session';

const session = (
	clientId: number,
	id: number,
	enteredAt: number,
	{ isMe = false, isConnected = true } = {}
): any => ( {
	clientId,
	isMe,
	isConnected,
	collaboratorInfo: { id, enteredAt },
} );

describe( 'isOldestOwnSession', () => {
	it( 'is true without collaboration, and beside other users only', () => {
		expect( isOldestOwnSession( [] ) ).toBe( true );
		expect(
			isOldestOwnSession( [
				session( 1, 5, 100 ),
				session( 2, 6, 200, { isMe: true } ),
			] )
		).toBe( true );
	} );

	it.each( [
		[ 'the later one entered later', 100, 200 ],
		[ 'both entered at once', 100, 100 ],
	] )( 'picks one of two tabs when %s', ( _, first, second ) => {
		const picked = [ 1, 2 ].filter( ( me ) =>
			isOldestOwnSession( [
				session( 1, 5, first, { isMe: me === 1 } ),
				session( 2, 5, second, { isMe: me === 2 } ),
			] )
		);
		expect( picked ).toEqual( [ 1 ] );
	} );

	it( 'passes over a tab that is gone', () => {
		expect(
			isOldestOwnSession( [
				session( 1, 5, 100, { isConnected: false } ),
				session( 2, 5, 200, { isMe: true } ),
			] )
		).toBe( true );
	} );
} );
