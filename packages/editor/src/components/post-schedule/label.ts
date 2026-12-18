import { __, _x, sprintf, isRTL } from '@wordpress/i18n';
import { getSettings, getDate, dateI18n } from '@wordpress/date';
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
	// in that case. Like the rest of `@wordpress/date`, this relies on the
	// timezone data it ships, which ends in 2030, and on how it reads the hour
	// that repeats when clocks go back. It also misses an abbreviation that
	// changes without the offset, which only happens when a timezone's rules
	// change.
	if (
		Number( dateI18n( 'Z', date ) ) / 3600 !==
		Number( timezone.offset )
	) {
		const abbreviation = dateI18n( 'T', date );
		return isNaN( Number( abbreviation ) )
			? abbreviation
			: `UTC${ abbreviation }`;
	}

	if ( timezone.abbr && isNaN( Number( timezone.abbr ) ) ) {
		return timezone.abbr;
	}

	const symbol = timezone.offset < 0 ? '' : '+';
	return `UTC${ symbol }${ timezone.offsetFormatted }`;
}

function isTimezoneSameAsSiteTimezone( date: Date ) {
	// PHP's "Z" format is the site's UTC offset in seconds on that date.
	const siteOffset = Number( dateI18n( 'Z', date ) ) / 60;
	return siteOffset === -date.getTimezoneOffset();
}

function isSameDay( left: Date, right: Date ) {
	return (
		left.getDate() === right.getDate() &&
		left.getMonth() === right.getMonth() &&
		left.getFullYear() === right.getFullYear()
	);
}
