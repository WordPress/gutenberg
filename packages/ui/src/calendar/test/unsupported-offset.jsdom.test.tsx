import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TZDate } from '@daypicker/react';
import { Calendar, RangeCalendar } from '..';
import { getTimeZoneFallback } from '../utils/time-zone';

const OriginalDateTimeFormat = Intl.DateTimeFormat;
let rejectedTimeZones: string[] = [];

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
			rejectedTimeZones.push( options?.timeZone ?? '' );
			throw new RangeError(
				`Invalid time zone specified: ${ options?.timeZone }`
			);
		}
		super( locales, options );
	}
}

describe( 'Calendar with a UTC offset the environment does not support', () => {
	beforeEach( () => {
		rejectedTimeZones = [];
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
		// Only count what the calendar itself asks `Intl` for.
		rejectedTimeZones = [];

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
		// The equivalent `UTC` time zone is used throughout, so `Intl` only
		// rejects the offset once, when it is checked.
		expect( rejectedTimeZones ).toEqual( [ '+00:00' ] );
	} );

	it( 'navigates and selects days in the offset', async () => {
		const user = userEvent.setup();
		const onValueChange = vi.fn();

		render(
			<Calendar
				timeZone="-09:30"
				defaultMonth={ new TZDate( 2026, 6, 1, '-09:30' ) }
				onValueChange={ onValueChange }
			/>
		);

		await user.click(
			screen.getByRole( 'button', { name: 'Next month' } )
		);
		expect(
			screen.getByRole( 'grid', { name: 'August 2026' } )
		).toBeVisible();

		await user.click(
			screen.getByRole( 'button', { name: 'Saturday, August 15, 2026' } )
		);
		expect( onValueChange.mock.calls[ 0 ][ 0 ].getTime() ).toBe(
			new TZDate( 2026, 7, 15, '-09:30' ).getTime()
		);
		expect(
			screen.getByRole( 'button', {
				name: 'Saturday, August 15, 2026, selected',
			} )
		).toBeVisible();

		await user.keyboard( '{ArrowRight}' );
		expect(
			screen.getByRole( 'button', { name: 'Sunday, August 16, 2026' } )
		).toHaveFocus();
	} );

	it( 'falls back to an equivalent time zone or the offset', () => {
		expect( getTimeZoneFallback( 'Asia/Tokyo' ) ).toBeUndefined();
		expect( getTimeZoneFallback( '+00:00' ) ).toEqual( {
			timeZone: 'UTC',
		} );
		expect( getTimeZoneFallback( '-05:00' ) ).toEqual( {
			timeZone: 'Etc/GMT+5',
		} );
		expect( getTimeZoneFallback( '+05' ) ).toEqual( {
			timeZone: 'Etc/GMT-5',
		} );
		expect( getTimeZoneFallback( '+05:30' ) ).toEqual( { offset: 330 } );
		expect( getTimeZoneFallback( '+0530' ) ).toEqual( { offset: 330 } );
		expect( getTimeZoneFallback( '-09:30' ) ).toEqual( {
			offset: -570,
		} );
		// Invalid values are left to throw, as they do where offsets work.
		expect( getTimeZoneFallback( '+24:00' ) ).toBeUndefined();
		expect( getTimeZoneFallback( 'Mars/Olympus' ) ).toBeUndefined();
	} );
} );
