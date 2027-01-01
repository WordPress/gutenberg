import { describe, expect, test } from 'vitest';
import { getInitialAttributes, is12HourFormat, isValidDatetime } from '../edit';

const postDateBinding = {
	source: 'core/post-data',
	args: { field: 'date' },
};

describe( 'getInitialAttributes', () => {
	test( 'sets the current date on a new block outside a Query Loop', () => {
		const initialAttributes = getInitialAttributes( {}, false );

		expect( initialAttributes ).toEqual( {
			datetime: expect.any( Date ),
		} );
	} );

	test( 'binds a new block inside a Query Loop to the post date', () => {
		expect( getInitialAttributes( {}, true ) ).toEqual( {
			metadata: { bindings: { datetime: postDateBinding } },
		} );
	} );

	test( 'keeps other metadata when binding inside a Query Loop', () => {
		const metadata = {
			name: 'Published',
			bindings: {
				isLink: { source: 'core/pattern-overrides' },
			},
		};

		expect( getInitialAttributes( { metadata }, true ) ).toEqual( {
			metadata: {
				name: 'Published',
				bindings: {
					isLink: { source: 'core/pattern-overrides' },
					datetime: postDateBinding,
				},
			},
		} );
	} );

	test( 'sets the current date when the date is reset outside a Query Loop', () => {
		expect( getInitialAttributes( { datetime: null }, false ) ).toEqual( {
			datetime: expect.any( Date ),
		} );
	} );

	test( 'binds to the post date when the date is reset inside a Query Loop', () => {
		const initialAttributes = getInitialAttributes(
			{ datetime: null },
			true
		);

		expect( initialAttributes ).toStrictEqual( {
			datetime: undefined,
			metadata: { bindings: { datetime: postDateBinding } },
		} );
	} );

	test.each( [ true, false ] )(
		'leaves a block with a date unchanged (in Query Loop: %p)',
		( isDescendentOfQueryLoop ) => {
			expect(
				getInitialAttributes(
					{ datetime: '2026-08-13T18:23:17.437Z' },
					isDescendentOfQueryLoop
				)
			).toBeNull();
		}
	);

	test.each( [ true, false ] )(
		'leaves a block with a date binding unchanged (in Query Loop: %p)',
		( isDescendentOfQueryLoop ) => {
			expect(
				getInitialAttributes(
					{
						metadata: {
							bindings: {
								datetime: {
									source: 'core/post-data',
									args: { field: 'modified' },
								},
							},
						},
					},
					isDescendentOfQueryLoop
				)
			).toBeNull();
		}
	);
} );

describe( 'is12HourFormat', () => {
	test.each( [
		[ '', false ],
		[ 'H:i', false ],
		[ 'g:i A', true ],
		[ 'g:i a', true ],
		[ 'h:i', true ],
		[ '\\g\\r\\e\\a\\t', false ],
	] )( 'is12HourFormat( %p ) = %p', ( format, expected ) => {
		expect( is12HourFormat( format ) ).toBe( expected );
	} );
} );

describe( 'isValidDatetime', () => {
	test.each( [
		[ undefined, false ],
		[ '', false ],
		[ 'Post Modified Date', false ],
		[ '2026-11-05T11:38:45', true ],
		[ '2026-11-05T11:38:45-08:00', true ],
		[ new Date( '2026-11-05T11:38:45Z' ), true ],
		[ new Date( 'invalid' ), false ],
	] )( 'isValidDatetime( %p ) = %p', ( datetime, expected ) => {
		expect( isValidDatetime( datetime ) ).toBe( expected );
	} );
} );
