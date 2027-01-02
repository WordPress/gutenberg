import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TZDate } from '@daypicker/react';
import { Calendar, RangeCalendar } from '..';

/**
 * Makes `Intl.DateTimeFormat` reject a UTC offset as a time zone, like
 * browsers before Chrome 120, Firefox 121 and Safari 17.4 do. Current Node
 * and browsers accept offsets.
 *
 * Call it before creating any date in an offset: `@date-fns/tz` keeps the
 * formatter of a time zone `Intl` accepted, and would then stop asking `Intl`.
 *
 * @return A function that returns how many time zones were rejected so far.
 */
function rejectOffsetTimeZones() {
	const IntlDateTimeFormat = Intl.DateTimeFormat;
	const spy = vi
		.spyOn( Intl, 'DateTimeFormat' )
		.mockImplementation( function DateTimeFormat( locales, options ) {
			if ( /^[+-]\d/.test( options?.timeZone ?? '' ) ) {
				throw new RangeError(
					`Invalid time zone specified: ${ options?.timeZone }`
				);
			}
			return new IntlDateTimeFormat( locales, options );
		} );

	return () =>
		spy.mock.results.filter( ( result ) => result.type === 'throw' ).length;
}

describe( 'Calendar with a UTC offset the environment does not support', () => {
	it( 'renders a range calendar in the UTC+0 offset of a site without a named time zone', () => {
		const getRejectionCount = rejectOffsetTimeZones();
		const from = new TZDate( 2026, 6, 5, '+00:00' );
		const to = new TZDate( 2026, 6, 10, '+00:00' );
		const rejectionCountBeforeRender = getRejectionCount();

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
		// The calendar must not hand the offset to `Intl` on every date
		// operation, which `@date-fns/tz` does for a time zone `Intl` rejects.
		expect(
			getRejectionCount() - rejectionCountBeforeRender
		).toBeLessThanOrEqual( 1 );
	} );

	it( 'shows the days of a whole-hour offset, not of the environment time zone', () => {
		rejectOffsetTimeZones();
		// Midnight on July 10 at +05:00 is still July 9 in UTC.
		const date = new TZDate( 2026, 6, 10, '+05:00' );

		render(
			<Calendar
				timeZone="+05:00"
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
	} );
} );
