import { __, isRTL, sprintf } from '@wordpress/i18n';
import { useMemo } from '@wordpress/element';
import { enUS } from 'date-fns/locale';
import type { Modifiers, BaseProps } from '../types';
import { getTimeZoneFallback, OffsetTZDate, shiftToOffset } from './time-zone';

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

		// Browsers before Chrome 120, Firefox 121 and Safari 17.4 don't accept
		// a UTC offset such as `+05:30` as a time zone. A whole-hour offset is
		// replaced with its equivalent `Etc/GMT` time zone. For any other
		// offset, each date is formatted in UTC after shifting it by the
		// offset, which shows the same wall-clock date as the offset would.
		const fallback = getTimeZoneFallback( timeZone );
		const calendarTimeZone =
			fallback && 'timeZone' in fallback ? fallback.timeZone : timeZone;
		const offset =
			fallback && 'offset' in fallback ? fallback.offset : undefined;
		const createFormatter = ( options: Intl.DateTimeFormatOptions ) => {
			if ( offset === undefined ) {
				return new Intl.DateTimeFormat( localeCode, {
					...options,
					timeZone: calendarTimeZone,
				} );
			}
			const formatter = new Intl.DateTimeFormat( localeCode, {
				...options,
				timeZone: 'UTC',
			} );
			return {
				format: ( date: Date ) =>
					formatter.format( shiftToOffset( date, offset ) ),
				formatToParts: ( date: Date ) =>
					formatter.formatToParts( shiftToOffset( date, offset ) ),
			};
		};

		// ie. April 2025
		const monthNameFormatter = createFormatter( {
			calendar: 'gregory',
			year: 'numeric',
			month: 'long',
		} );
		// ie. M, T, W, T, F, S, S
		const weekdayNarrowFormatter = createFormatter( {
			calendar: 'gregory',
			weekday: 'narrow',
		} );
		// ie. Monday, Tuesday, Wednesday, Thursday, Friday, Saturday, Sunday
		const weekdayLongFormatter = createFormatter( {
			calendar: 'gregory',
			weekday: 'long',
		} );
		// ie. Monday, April 29, 2025
		const fullDateFormatter = createFormatter( {
			calendar: 'gregory',
			weekday: 'long',
			year: 'numeric',
			month: 'long',
			day: 'numeric',
		} );
		const dayNumberFormatter = createFormatter( {
			calendar: 'gregory',
			day: 'numeric',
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
			timeZone: calendarTimeZone,
			// For an offset without an equivalent time zone, react-day-picker
			// still builds its days in the offset, which `TZDate` parses without
			// `Intl`. Only "today", which the weekday headers are derived from,
			// needs a string form that avoids `Intl`.
			...( offset === undefined
				? {}
				: {
						dateLib: {
							today: () =>
								new OffsetTZDate( Date.now(), timeZone ),
						},
					} ),
		} as const;
	}, [ locale, timeZone, mode ] );
};
