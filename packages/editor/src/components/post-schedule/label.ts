import { __, _x, sprintf, isRTL } from '@wordpress/i18n';
import {
	getSettings,
	getDate,
	dateI18n,
	date as formatDate,
} from '@wordpress/date';
import { useSelect } from '@wordpress/data';
import { store as editorStore } from '../../store';

/**
 * Renders the PostScheduleLabel component.
 *
 * @param props      Props.
 * @param props.full Whether to get the full label or not. Default is false.
 *
 * @return The rendered component.
 */
export default function PostScheduleLabel( props: { full?: boolean } ) {
	return usePostScheduleLabel( props );
}

/**
 * Custom hook to get the label for post schedule.
 *
 * @param options      Options for the hook.
 * @param options.full Whether to get the full label or not. Default is false.
 *
 * @return The label for post schedule.
 */
export function usePostScheduleLabel( {
	full = false,
}: { full?: boolean } = {} ) {
	const { date, isFloating } = useSelect(
		( select ) => ( {
			date: select( editorStore ).getEditedPostAttribute( 'date' ) as
				string | null | undefined,
			isFloating: select( editorStore ).isEditedPostDateFloating(),
		} ),
		[]
	);

	return full
		? getFullPostScheduleLabel( date )
		: getPostScheduleLabel( date, { isFloating } );
}

export function getFullPostScheduleLabel(
	dateAttribute: string | null | undefined
) {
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

export function getPostScheduleLabel(
	dateAttribute: string | null | undefined,
	{
		isFloating = false,
		now = new Date(),
	}: { isFloating?: boolean; now?: Date } = {}
) {
	if ( ! dateAttribute || isFloating ) {
		return __( 'Immediately' );
	}

	const date = getDate( dateAttribute );

	// If the user timezone does not equal the site timezone then using words
	// like 'tomorrow' is confusing, so show the full date. Check both dates,
	// since two timezones can share an offset now and differ after a DST change.
	if (
		! isTimezoneSameAsSiteTimezone( now ) ||
		! isTimezoneSameAsSiteTimezone( date )
	) {
		return getFullPostScheduleLabel( dateAttribute );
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

	const symbol = timezone.offset < 0 ? '' : '+';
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
