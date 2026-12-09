import { describe, expect, it, vi } from 'vitest';
import {
	getReactionEmojisFromSetting,
	hexKeyToEmoji,
} from '../reaction-emojis';

vi.hoisted( () => globalThis.wpVitest.mockMatchMedia() );

describe( 'hexKeyToEmoji', () => {
	it( 'uses the fully qualified emoji of a default reaction', () => {
		expect( hexKeyToEmoji( '2764' ) ).toBe( '\u{2764}\u{FE0F}' );
	} );

	it( 'builds any other emoji from its code points', () => {
		expect( hexKeyToEmoji( '1f468-200d-1f4bb' ) ).toBe(
			'\u{1F468}\u{200D}\u{1F4BB}'
		);
	} );

	it.each( [ '', '110000', 'zzzz', '2764-' ] )(
		'returns the malformed key %j as is',
		( hexKey ) => {
			expect( hexKeyToEmoji( hexKey ) ).toBe( hexKey );
		}
	);
} );

describe( 'getReactionEmojisFromSetting', () => {
	it( 'offers no emoji when the setting is missing', () => {
		expect( getReactionEmojisFromSetting( undefined ) ).toEqual( [] );
	} );

	it( 'keeps an empty list, which turns adding reactions off', () => {
		expect( getReactionEmojisFromSetting( [] ) ).toEqual( [] );
	} );

	it( 'uses the emoji the server supplied', () => {
		const setting = [
			{ emoji: '🦄', hex_key: '1f984', label: 'unicorn' },
			{ emoji: '🚀', hex_key: '1f680', label: 'rocket' },
		];

		expect( getReactionEmojisFromSetting( setting ) ).toEqual( [
			{
				emoji: '🦄',
				hexKey: '1f984',
				label: 'unicorn',
				sentenceLabel: 'unicorn',
			},
			// A default emoji keeps the editor's own labels.
			{
				emoji: '🚀',
				hexKey: '1f680',
				label: 'Rocket',
				sentenceLabel: 'rocket',
			},
		] );
	} );
} );
