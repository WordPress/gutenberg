import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TZDate } from '@daypicker/react';
import { Calendar, RangeCalendar } from '..';

const OriginalDateTimeFormat = Intl.DateTimeFormat;

/**
 * Rejects a UTC offset as a time zone, like browsers before Chrome 120,
 * Firefox 121 and Safari 17.4 do. Current Node and browsers accept offsets.
 */
class DateTimeFormatWithoutOffsets extends OriginalDateTimeFormat {
	constructor(
		locales?: string | string[],
		options?: Intl.DateTimeFormatOptions
	) {
		if ( /^[+-]\d/.test( options?.timeZone ?? '' ) ) {
			throw new RangeError(
				`Invalid time zone specified: ${ options?.timeZone }`
			);
		}
		super( locales, options );
	}
}

describe( 'Calendar with a UTC offset the environment does not support', () => {
	beforeEach( () => {
		Intl.DateTimeFormat =
			DateTimeFormatWithoutOffsets as typeof Intl.DateTimeFormat;
	} );

	afterEach( () => {
		Intl.DateTimeFormat = OriginalDateTimeFormat;
	} );

	it( 'shows the days of the offset, not of the environment time zone', () => {
		// Midnight on July 10 at +05:30 is still July 9 in UTC.
		const date = new TZDate( 2026, 6, 10, '+05:30' );

		render(
			<Calendar
				timeZone="+05:30"
				defaultValue={ date }
				defaultMonth={ date }
			/>
		);

		expect(
			screen.getByRole( 'grid', { name: 'July 2026' } )
		).toBeVisible();
		expect(
			screen.getByRole( 'button', {
				name: 'Friday, July 10, 2026, selected',
			} )
		).toHaveTextContent( '10' );
		expect(
			screen.getAllByRole( 'columnheader', { hidden: true } )[ 0 ]
		).toHaveAccessibleName( 'Sunday' );
	} );

	it( 'renders a range calendar in the UTC+0 offset of a site without a named time zone', () => {
		const from = new TZDate( 2026, 6, 5, '+00:00' );
		const to = new TZDate( 2026, 6, 10, '+00:00' );

		render(
			<RangeCalendar
				timeZone="+00:00"
				defaultValue={ { from, to } }
				defaultMonth={ from }
			/>
		);

		expect(
			screen.getByRole( 'button', {
				name: 'Sunday, July 5, 2026, selected',
			} )
		).toBeVisible();
		expect(
			screen.getByRole( 'button', {
				name: 'Friday, July 10, 2026, selected',
			} )
		).toBeVisible();
	} );
} );
