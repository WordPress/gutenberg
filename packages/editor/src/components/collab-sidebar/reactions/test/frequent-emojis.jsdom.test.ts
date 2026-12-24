import { describe, expect, it } from 'vitest';
import { getFrequentEmojiKeys } from '../frequent-emojis';

describe( 'getFrequentEmojiKeys', () => {
	it( 'fills the list with the named emoji when recorded ones are no longer allowed', () => {
		const recorded = Array.from( { length: 30 }, ( _, index ) => ( {
			key: ( 0x1f600 + index ).toString( 16 ),
			count: 1,
		} ) );

		expect(
			getFrequentEmojiKeys(
				recorded,
				[ '1f984', '2764' ],
				( key ) => key === '1f600'
			)
		).toEqual( [ '1f600', '1f984', '2764' ] );
	} );
} );
