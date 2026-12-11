import { __, isRTL, sprintf } from '@wordpress/i18n';
import { useMemo } from '@wordpress/element';
import { enUS } from 'date-fns/locale';
import type { Modifiers, BaseProps } from '../types';

type IntlLocaleWithInfo = Intl.Locale & {
	getWeekInfo?: () => { firstDay?: number };
	weekInfo?: { firstDay?: number };
	textInfo?: { direction?: string };
};

function isLocaleRTL( locale: IntlLocaleWithInfo ) {
	const direction = ( locale.getTextInfo?.() ?? locale.textInfo )?.direction;
	if ( direction ) {
		return direction === 'rtl';
	}
	return [
		'ar', // Arabic
		'he', // Hebrew
		'fa', // Persian (Farsi)
		'ur', // Urdu
		'ps', // Pashto
		'syr', // Syriac
		'dv', // Divehi
		'ku', // Kurdish (Sorani)
		'ckb', // Central Kurdish (Sorani)
		'ug', // Uyghur
		'yi', // Yiddish
	].includes( locale.language );
}

function getSupportedLocaleCode( localeCode: string | undefined ) {
	if ( ! localeCode ) {
		return;
	}

	let supportedLocaleCode: string | undefined;
	try {
		supportedLocaleCode = Intl.DateTimeFormat.supportedLocalesOf( [
			localeCode,
		] )[ 0 ];
	} catch {
		// Invalid BCP 47 language tags are expected to use the fallback locale.
	}
	return supportedLocaleCode;
}

const WHOLE_HOUR_OFFSET_PATTERN = /^([+-])(\d{2})(?::?00)?$/;

/**
 * Returns the time zone to run the calendar in.
 *
 * A whole-hour UTC offset from `-12:00` to `+14:00`, such as `+00:00` or
 * `-05:00`, is replaced with its equivalent `UTC` or `Etc/GMT` time zone,
 * which shows the same dates. Browsers before Chrome 120, Firefox 121 and
 * Safari 17.4 don't accept a UTC offset as a time zone, but they do accept
 * those. Any other value is returned as is.
 *
 * @param timeZone The time zone (IANA or UTC offset).
 * @return The time zone to use.
 */
function getCalendarTimeZone( timeZone: BaseProps[ 'timeZone' ] ) {
	const match = timeZone?.match( WHOLE_HOUR_OFFSET_PATTERN );
	if ( ! match ) {
		return timeZone;
	}

	const [ , sign, hours ] = match;
	if ( Number( hours ) === 0 ) {
		return 'UTC';
	}
	// `Etc/GMT` time zones only exist from `Etc/GMT-14` to `Etc/GMT+12`.
	if ( Number( hours ) > ( sign === '+' ? 14 : 12 ) ) {
		return timeZone;
	}
	// They count west of UTC, so their sign is inverted.
	return `Etc/GMT${ sign === '+' ? '-' : '+' }${ Number( hours ) }`;
}

function getWeekStartsOn( locale: IntlLocaleWithInfo ) {
	const firstDay = ( locale.getWeekInfo?.() ?? locale.weekInfo )?.firstDay;
	if ( firstDay === undefined || firstDay < 1 || firstDay > 7 ) {
		return;
	}
	return ( firstDay % 7 ) as NonNullable< BaseProps[ 'weekStartsOn' ] >;
}

/**
 * Returns localization props for the calendar components.
 *
 * Notes:
 * - the following props should be intended as defaults, and should
 *   be overridden by consumer props if listed as public props.
 * - It is possible for the translated strings to use a different locale
 *   than the formatted dates. This is because the translation function doesn't
 *   expose the locale used for the translated strings, meaning that dates are
 *   formatted using the date locale props. When a supported locale is provided,
 *   it also determines `dir`; otherwise, `dir` follows the translation context.
 *   For a correct localized experience, consumers should make sure that the
 *   translation context and date-text locale are consistent.
 * @param props
 * @param props.locale
 * @param props.timeZone
 * @param props.mode
 */
export const useLocalizationProps = ( {
	locale,
	timeZone,
	mode,
}: {
	locale: BaseProps[ 'locale' ];
	timeZone: BaseProps[ 'timeZone' ];
	mode: 'single' | 'range';
} ) => {
	return useMemo( () => {
		const isLocaleString = typeof locale === 'string';
		const dateFnsLocale =
			isLocaleString || locale === undefined ? enUS : locale;
		const supportedLocaleCode = getSupportedLocaleCode(
			isLocaleString ? locale : locale?.code
		);
		const localeCode = supportedLocaleCode ?? 'en-US';
		const intlLocale = new Intl.Locale( localeCode ) as IntlLocaleWithInfo;
		const isRightToLeft =
			supportedLocaleCode !== undefined
				? isLocaleRTL( intlLocale )
				: isRTL();
		// Unsupported custom date-fns locales keep their own week-start option.
		const weekStartsOn =
			isLocaleString || supportedLocaleCode !== undefined
				? getWeekStartsOn( intlLocale )
				: undefined;

		const calendarTimeZone = getCalendarTimeZone( timeZone );

		// ie. April 2025
		const monthNameFormatter = new Intl.DateTimeFormat( localeCode, {
			calendar: 'gregory',
			year: 'numeric',
			month: 'long',
			timeZone: calendarTimeZone,
		} );
		// ie. M, T, W, T, F, S, S
		const weekdayNarrowFormatter = new Intl.DateTimeFormat( localeCode, {
			calendar: 'gregory',
			weekday: 'narrow',
			timeZone: calendarTimeZone,
		} );
		// ie. Monday, Tuesday, Wednesday, Thursday, Friday, Saturday, Sunday
		const weekdayLongFormatter = new Intl.DateTimeFormat( localeCode, {
			calendar: 'gregory',
			weekday: 'long',
			timeZone: calendarTimeZone,
		} );
		// ie. Monday, April 29, 2025
		const fullDateFormatter = new Intl.DateTimeFormat( localeCode, {
			calendar: 'gregory',
			weekday: 'long',
			year: 'numeric',
			month: 'long',
			day: 'numeric',
			timeZone: calendarTimeZone,
		} );
		const dayNumberFormatter = new Intl.DateTimeFormat( localeCode, {
			calendar: 'gregory',
			day: 'numeric',
			timeZone: calendarTimeZone,
		} );

		// Note: the following props should be intended as defaults, and should
		// be overridden by consumer props if listed as public props.
		return {
			'aria-label':
				mode === 'single'
					? __( 'Date calendar' )
					: __( 'Date range calendar' ),
			labels: {
				/** The label for the navigation toolbar. */
				labelNav: () => __( 'Navigation bar' ),
				/**
				 * The label for the month grid.
				 * @param date
				 */
				labelGrid: monthNameFormatter.format,
				/**
				 * The label for the gridcell, when the calendar is not interactive.
				 * @param date
				 * @param modifiers
				 */
				labelGridcell: (
					date: Date,
					/** The modifiers for the day. */
					modifiers?: Modifiers
				) => {
					const formattedDate = fullDateFormatter.format( date );
					let label = formattedDate;
					if ( modifiers?.today ) {
						label = sprintf(
							// translators: %s is the full date (e.g. "Monday, April 29, 2025")
							__( 'Today, %s' ),
							formattedDate
						);
					}
					return label;
				},
				/** The label for the "next month" button. */
				labelNext: () => __( 'Next month' ),
				/** The label for the "previous month" button. */
				labelPrevious: () => __( 'Previous month' ),
				/**
				 * The label for the day button.
				 * @param date
				 * @param modifiers
				 */
				labelDayButton: (
					date: Date,
					/** The modifiers for the day. */
					modifiers?: Modifiers
				) => {
					const formattedDate = fullDateFormatter.format( date );
					let label = formattedDate;
					if ( modifiers?.today && modifiers?.selected ) {
						return sprintf(
							// translators: %s is the full date (e.g. "Monday, April 29, 2025")
							__( 'Today, %s, selected' ),
							formattedDate
						);
					}
					if ( modifiers?.today ) {
						label = sprintf(
							// translators: %s is the full date (e.g. "Monday, April 29, 2025")
							__( 'Today, %s' ),
							formattedDate
						);
					}
					if ( modifiers?.selected ) {
						label = sprintf(
							// translators: %s is the full date (e.g. "Monday, April 29, 2025")
							__( '%s, selected' ),
							formattedDate
						);
					}
					return label;
				},
				/**
				 * The label for the weekday.
				 * @param date
				 */
				labelWeekday: weekdayLongFormatter.format,
			},
			locale: dateFnsLocale,
			lang: localeCode,
			dir: isRightToLeft ? 'rtl' : 'ltr',
			...( weekStartsOn === undefined ? {} : { weekStartsOn } ),
			formatters: {
				// Some locales append a literal suffix to a standalone day,
				// such as `日` in `ja` / `zh` or the trailing period in `cs`
				// (`15.`), which doesn't belong in a calendar grid. Only keep
				// the localized day number.
				formatDay: ( date: Date ) =>
					dayNumberFormatter
						.formatToParts( date )
						.find( ( part ) => part.type === 'day' )?.value ??
					dayNumberFormatter.format( date ),
				formatWeekdayName: weekdayNarrowFormatter.format,
				formatCaption: monthNameFormatter.format,
			},
			// `@date-fns/tz` reads an offset between `-00:01` and `-00:59`, such
			// as `-00:30`, as east of UTC, because it takes the sign from the
			// hours and `-00` is 0. The days are then an hour off from the
			// formatters, so each day is labelled as the day before.
			// See https://github.com/date-fns/tz/issues/80.
			timeZone: calendarTimeZone,
		} as const;
	}, [ locale, timeZone, mode ] );
};
