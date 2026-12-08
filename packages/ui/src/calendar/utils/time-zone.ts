import { TZDate } from '@daypicker/react';

const OFFSET_PATTERN = /^([+-])(\d{2})(?::?(\d{2}))?$/;

/**
 * Returns the offset, in minutes east of UTC, of a `±HH:MM` time zone that
 * this environment's `Intl` doesn't accept. Browsers only accept UTC offsets
 * as time zones from Chrome 120, Firefox 121 and Safari 17.4.
 *
 * Returns `undefined` when there is nothing to work around: no time zone, a
 * time zone `Intl` accepts, or a value that isn't an offset. An unknown time
 * zone name is left to fail as before, so a typo isn't silently ignored.
 *
 * @param timeZone The time zone (IANA or UTC offset).
 * @return The offset in minutes, or `undefined`.
 */
export function getUnsupportedOffset(
	timeZone: string | undefined
): number | undefined {
	if ( ! timeZone ) {
		return;
	}

	try {
		new Intl.DateTimeFormat( 'en-US', { timeZone } );
		return;
	} catch {
		// Only an offset can be worked around below.
	}

	const match = OFFSET_PATTERN.exec( timeZone );
	if ( ! match ) {
		return;
	}

	const [ , sign, hours, minutes = '00' ] = match;
	if ( Number( minutes ) >= 60 ) {
		return;
	}

	const offset = Number( hours ) * 60 + Number( minutes );
	return sign === '-' ? -offset : offset;
}

/**
 * Returns a date that, formatted in UTC, shows the wall-clock date and time
 * of `date` in a fixed offset.
 *
 * @param date   The date to shift.
 * @param offset The offset, in minutes east of UTC.
 * @return The shifted date.
 */
export function shiftToOffset( date: Date, offset: number ) {
	return new Date( date.getTime() + offset * 60_000 );
}

/**
 * A `TZDate` whose string form doesn't need `Intl` to accept its time zone.
 *
 * react-day-picker keys each weekday header with `String( weekday )`, and
 * `TZDate`'s own `toString()` asks `Intl.DateTimeFormat` for the time zone's
 * name, which throws for an offset that `Intl` doesn't accept. Dates derived
 * from this one, such as by `startOfWeek` or `addDays`, keep the class.
 */
export class OffsetTZDate extends TZDate {
	toString() {
		return this.toISOString();
	}

	[ Symbol.for( 'constructDateFrom' ) ]( date: Date | number | string ) {
		return new OffsetTZDate( +new Date( date ), this.timeZone );
	}
}
