import { __, _x, isRTL, sprintf } from '@wordpress/i18n';
import {
	date as formatDate,
	dateI18n,
	getDate,
	getSettings,
} from '@wordpress/date';

/*
 * The publish date wording of the post summary, as the editor's
 * `getPostScheduleLabel()` and `getFullPostScheduleLabel()` have it. This
 * script module can't import the editor, so the strings keep their source and
 * context to share its translations.
 */

/**
 * The full publish date with the site's timezone, e.g. "November 5, 2026
 * 9:24 am UTC+0".
 *
 * @param dateAttribute The post date.
 * @return The full label.
 */
export function getFullPublishDateLabel( dateAttribute: string | null ) {
	const date = getDate( dateAttribute );

	const timezoneAbbreviation = getTimezoneAbbreviation( date );
	const formattedDate = dateI18n(
		// translators: Use a non-breaking space between 'g:i' and 'a' if appropriate.
		_x( 'F j, Y g:i\xa0a', 'post schedule full date format' ),
		date
	);
	return isRTL()
		? `${ timezoneAbbreviation } ${ formattedDate }`
		: `${ formattedDate } ${ timezoneAbbreviation }`;
}

/**
 * The publish date in words, the first that applies:
 *
 * 1. "Immediately", for a reset or floating date;
 * 2. the full date with the site's timezone, when the user's timezone differs
 *    from the site's, as "today" or "tomorrow" would be ambiguous;
 * 3. "Today at 9:24 am";
 * 4. "Tomorrow at 9:24 am";
 * 5. "November 12 9:24 am", within the current year;
 * 6. "November 12, 2027 9:24 am", otherwise.
 *
 * @param dateAttribute      The post date.
 * @param options            Options.
 * @param options.isFloating Whether the date floats, see isDateFloating().
 * @param options.now        The current date, for tests.
 * @return The label.
 */
export function getPublishDateLabel(
	dateAttribute: string | null | undefined,
	{ isFloating = false, now = new Date() } = {}
) {
	if ( ! dateAttribute || isFloating ) {
		return __( 'Immediately' );
	}

	const date = getDate( dateAttribute );

	// Check both dates, since two timezones can share an offset now and differ
	// after a DST change.
	if (
		! isTimezoneSameAsSiteTimezone( now ) ||
		! isTimezoneSameAsSiteTimezone( date )
	) {
		return getFullPublishDateLabel( dateAttribute );
	}

	if ( isSameDay( date, now ) ) {
		return sprintf(
			// translators: %s: Time of day the post is scheduled for.
			__( 'Today at %s' ),
			// translators: If using a space between 'g:i' and 'a', use a non-breaking space.
			dateI18n( _x( 'g:i\xa0a', 'post schedule time format' ), date )
		);
	}

	const tomorrow = new Date( now );
	tomorrow.setDate( tomorrow.getDate() + 1 );

	if ( isSameDay( date, tomorrow ) ) {
		return sprintf(
			// translators: %s: Time of day the post is scheduled for.
			__( 'Tomorrow at %s' ),
			// translators: If using a space between 'g:i' and 'a', use a non-breaking space.
			dateI18n( _x( 'g:i\xa0a', 'post schedule time format' ), date )
		);
	}

	if ( date.getFullYear() === now.getFullYear() ) {
		return dateI18n(
			// translators: If using a space between 'g:i' and 'a', use a non-breaking space.
			_x( 'F j g:i\xa0a', 'post schedule date format without year' ),
			date
		);
	}

	return dateI18n(
		// translators: Use a non-breaking space between 'g:i' and 'a' if appropriate.
		_x( 'F j, Y g:i\xa0a', 'post schedule full date format' ),
		date
	);
}

function getTimezoneAbbreviation( date: Date ) {
	const { timezone } = getSettings();

	// The settings hold the site's abbreviation and offset for today, which a
	// DST change makes wrong for some dates. Read the abbreviation on the date
	// in that case. This is only as accurate as `@wordpress/date`, whose
	// timezone data ends in 2030 and can lack a timezone, and it misses an
	// abbreviation that changes without the offset.
	if ( getSiteOffset( date ) !== Number( timezone.offset ) * 60 ) {
		const abbreviation = dateI18n( 'T', date );
		// A numeric abbreviation, such as "-03", is an offset.
		return /^[+-]/.test( abbreviation )
			? `UTC${ abbreviation }`
			: abbreviation;
	}

	if ( timezone.abbr && isNaN( Number( timezone.abbr ) ) ) {
		return timezone.abbr;
	}

	const symbol = Number( timezone.offset ) < 0 ? '' : '+';
	return `UTC${ symbol }${ timezone.offsetFormatted }`;
}

function isTimezoneSameAsSiteTimezone( date: Date ) {
	return getSiteOffset( date ) === -date.getTimezoneOffset();
}

/**
 * The site's UTC offset on a date.
 *
 * @param date The date.
 * @return The offset in minutes, or NaN if it can't be read.
 */
function getSiteOffset( date: Date ) {
	const { timezone } = getSettings();

	// A manual UTC offset never changes, so it needs no formatting.
	if ( ! timezone.string ) {
		return Number( timezone.offset ) * 60;
	}

	// PHP's "Z" format is the site's UTC offset in seconds on that date. The
	// unlocalized formatter still follows Moment's global locale, which can
	// translate the digits. The NaN that results makes callers treat the
	// timezones as different.
	return Number( formatDate( 'Z', date ) ) / 60;
}

function isSameDay( left: Date, right: Date ) {
	return (
		left.getDate() === right.getDate() &&
		left.getMonth() === right.getMonth() &&
		left.getFullYear() === right.getFullYear()
	);
}
