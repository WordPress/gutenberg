import { TZDate } from '@daypicker/react';

const OFFSET_PATTERN = /^([+-])(\d{2})(?::?(\d{2}))?$/;

/**
 * How to handle a UTC offset time zone that `Intl` doesn't accept:
 *
 * - `timeZone`: an equivalent time zone that `Intl` accepts, for a whole-hour
 *   offset, such as `Etc/GMT-5` for `+05:00`.
 * - `offset`: the offset in minutes east of UTC, for an offset no such time
 *   zone exists for, such as `+05:30`.
 */
export type TimeZoneFallback = { timeZone: string } | { offset: number };

function isTimeZoneSupported( timeZone: string ) {
	try {
		new Intl.DateTimeFormat( 'en-US', { timeZone } );
		return true;
	} catch {
		return false;
	}
}

/**
 * Returns how to handle a `±HH:MM` time zone that this environment's `Intl`
 * doesn't accept. Browsers only accept UTC offsets as time zones from
 * Chrome 120, Firefox 121 and Safari 17.4.
 *
 * Returns `undefined` when there is nothing to work around: no time zone, a
 * time zone `Intl` accepts, or a value that isn't a valid offset. An unknown
 * time zone name is left to throw as before, so a typo isn't silently ignored.
 *
 * @param timeZone The time zone (IANA or UTC offset).
 * @return The fallback, or `undefined`.
 */
export function getTimeZoneFallback(
	timeZone: string | undefined
): TimeZoneFallback | undefined {
	if ( ! timeZone || isTimeZoneSupported( timeZone ) ) {
		return;
	}

	const match = OFFSET_PATTERN.exec( timeZone );
	if ( ! match ) {
		return;
	}

	const [ , sign, hours, minutes = '00' ] = match;
	if ( Number( hours ) > 23 || Number( minutes ) > 59 ) {
		return;
	}

	if ( Number( minutes ) === 0 ) {
		if ( Number( hours ) === 0 ) {
			return { timeZone: 'UTC' };
		}
		// `Etc/GMT` time zones count west of UTC, so their sign is inverted.
		const etcTimeZone = `Etc/GMT${ sign === '+' ? '-' : '+' }${ Number(
			hours
		) }`;
		if ( isTimeZoneSupported( etcTimeZone ) ) {
			return { timeZone: etcTimeZone };
		}
	}

	const offset = Number( hours ) * 60 + Number( minutes );
	return { offset: sign === '-' ? -offset : offset };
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
 * from this one, such as by `startOfWeek` or `addDays`, keep the class, so
 * values the calendar reports can be instances of it too; they are still
 * `TZDate`s.
 *
 * This can be removed once `tzName` in `@date-fns/tz` falls back for an offset
 * the way its `tzOffset` already does.
 */
export class OffsetTZDate extends TZDate {
	toString() {
		return this.toISOString();
	}

	[ Symbol.for( 'constructDateFrom' ) ]( date: Date | number | string ) {
		return new OffsetTZDate( +new Date( date ), this.timeZone );
	}
}
