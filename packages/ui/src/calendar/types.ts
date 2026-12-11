import type { Locale } from 'date-fns';
import type * as React from 'react';
import type { ComponentProps } from '../utils/types';

/**
 * The modifiers of a day, keyed by name. A value is `true` when the modifier
 * matches the day. Names include `selected`, `disabled`, `today`, `outside`,
 * `focused` and `hidden`. In `RangeCalendar`, they also include `range_start`,
 * `range_middle` and `range_end`.
 */
export type Modifiers = Record< string, boolean >;

/**
 * A value or a function that matches a specific day. The "Disabling Days"
 * section of the Calendar usage guidelines in Storybook shows every shape.
 */
type Matcher =
	| boolean
	| ( ( date: Date ) => boolean )
	| Date
	| Date[]
	| DateRange
	| DateBefore
	| DateAfter
	| DateInterval
	| DayOfWeek;
/**
 * Match a day falling after the specified date, with the date not included.
 */
type DateAfter = {
	after: Date;
};
/**
 * Match a day falling before the specified date, with the date not included.
 */
type DateBefore = {
	before: Date;
};
/**
 * An interval of dates. Differently from `DateRange`, the range ends here
 * are not included.
 */
type DateInterval = {
	before: Date;
	after: Date;
};
/**
 * A range of dates. The range can be open. Differently from
 * `DateInterval`, the range ends here are included.
 */
export type DateRange = {
	from: Date | undefined;
	to?: Date | undefined;
};
/**
 * Match dates being one of the specified days of the week (`0-6`, where `0` is
 * Sunday).
 */
type DayOfWeek = {
	dayOfWeek: number | number[];
};

/**
 * Shared handler type for `onValueChange` callbacks.
 * @template T - The value type.
 * @callback OnValueChangeHandler
 * @param {T}                                      value       - The new value after the event.
 * @param {Date}                                   triggerDate - The date when the event was triggered. This is
 *                                                             typically the day clicked or interacted with.
 * @param {Modifiers}                              modifiers   - The modifiers associated with the event.
 * @param {React.MouseEvent | React.KeyboardEvent} e           - The event object.
 */
export type OnValueChangeHandler< T > = (
	value: T,
	triggerDate: Date,
	modifiers: Modifiers,
	e: React.MouseEvent | React.KeyboardEvent
) => void;

export interface BaseProps extends Omit<
	ComponentProps< 'div' >,
	'onSelect' | 'defaultValue' | 'role'
> {
	/**
	 * The ARIA role for the calendar's root element.
	 *
	 * The default `application` role helps assistive technologies pass calendar
	 * navigation keys to the component. Its accessible name includes the current
	 * month.
	 *
	 * Changing this role can affect screen-reader keyboard navigation. Only
	 * override it for a tested composition. Apply roles that require additional
	 * behavior, such as `dialog`, to a wrapper.
	 *
	 * @default 'application'
	 */
	role?: ComponentProps< 'div' >[ 'role' ];

	/**
	 * Whether the selection is required.
	 * When `true`, there always needs to be a date selected.
	 * @default false
	 */
	required?: boolean;

	/**
	 * The initial month to show in the calendar view (uncontrolled).
	 * @default The current month
	 */
	defaultMonth?: Date;
	/**
	 * The month displayed in the calendar view (controlled). Use together with
	 * `onMonthChange` to change the month programmatically.
	 */
	month?: Date;
	/**
	 * The number of months displayed at once, clamped between 1 and 3.
	 * @default 1
	 */
	numberOfMonths?: number;
	/**
	 * When `true`, days from adjacent months are shown in the grid and receive
	 * the `outside` modifier and the class.
	 * @default false
	 */
	showOutsideDays?: boolean;
	/**
	 * When `true`, the calendar always shows a fixed number of weeks (e.g. 6)
	 * so the grid height does not change between months.
	 * @default false
	 */
	fixedWeeks?: boolean;
	/**
	 * The earliest month to start the month navigation.
	 */
	startMonth?: Date;
	/**
	 * The latest month to end the month navigation.
	 */
	endMonth?: Date;
	/**
	 * Focus the first selected day (if set) or today's date (if not disabled).
	 *
	 * Use this prop when the calendar should receive initial focus as it opens,
	 * such as in a calendar popover. Do not use it to move focus after updates
	 * to an open calendar.
	 */
	autoFocus?: boolean;
	/**
	 * Specify which days are disabled. Using `true` will disable all dates.
	 */
	disabled?: Matcher | Matcher[] | undefined;
	/**
	 * Disable the navigation buttons.
	 */
	disableNavigation?: boolean;
	/**
	 * Use custom labels, useful for translating the component.
	 *
	 * For a correct localized experience, consumers should make sure the locale
	 * used for translated labels and date text is consistent.
	 */
	labels?: {
		/**
		 * The label for the navigation toolbar.
		 * @default ""
		 */
		labelNav?: () => string;
		/**
		 * The label for the month grid.
		 * @default "LLLL y" (e.g. "November 2022")
		 */
		labelGrid?: ( date: Date ) => string;
		/**
		 * The label for the gridcell, when the calendar is not interactive.
		 * @default The formatted date.
		 */
		labelGridcell?: ( date: Date, modifiers?: Modifiers ) => string;
		/**
		 * The label for the "next month" button.
		 * @default "Next month"
		 */
		labelNext?: ( month: Date | undefined ) => string;
		/**
		 * The label for the "previous month" button.
		 * @default "Previous month"
		 */
		labelPrevious?: ( month: Date | undefined ) => string;
		/**
		 * The label for the day button.
		 * @default The formatted date.
		 */
		labelDayButton?: ( date: Date, modifiers?: Modifiers ) => string;
		/**
		 * The label for the weekday.
		 * @default ( date: Date ) => "Monday" | "Tuesday" | "Wednesday" | "Thursday" | "Friday" | "Saturday" | "Sunday"
		 */
		labelWeekday?: ( date: Date ) => string;
	};

	/**
	 * A BCP 47 locale code or date-fns locale object used to localize date text,
	 * numerals, the default text direction, and the first day of the week.
	 *
	 * The locale code derives the first day of the week when the browser provides
	 * that information, whether passed directly or through a date-fns locale
	 * object. Use `weekStartsOn` to override this default.
	 *
	 * Invalid or unsupported locale codes fall back to `en-US` for date text.
	 * A date-fns locale object with an unsupported code retains its own first-day
	 * setting.
	 *
	 * For a correct localized experience, consumers should make sure the locale
	 * used for translated labels and date text is consistent.
	 *
	 * The calendar always uses a Gregorian date grid. The locale does not change
	 * the underlying calendar system.
	 * @see https://github.com/date-fns/date-fns/tree/main/src/locale for a list of the supported locales
	 * @default The `enUS` locale from `date-fns/locale`
	 */
	locale?: Locale | string;
	/**
	 * The index of the first day of the week (0 - Sunday). Overrides the locale's
	 * one.
	 * @default Based on the `locale` prop when available
	 */
	weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6 | undefined;
	/**
	 * Event fired when the user navigates between months.
	 */
	onMonthChange?: ( month: Date ) => void;
	/**
	 * The time zone (IANA or UTC offset) to use in the calendar.
	 *
	 * See
	 * [Wikipedia](https://en.wikipedia.org/wiki/List_of_tz_database_time_zones)
	 * for the possible values.
	 *
	 * When working with time zones, use the `TZDate` object from the
	 * [`@date-fns/tz`](https://www.npmjs.com/package/@date-fns/tz) package
	 * instead of the native `Date` object.
	 */
	timeZone?: string;
}

export interface SingleProps {
	/**
	 * The selected date (controlled). Use `null` when there is no selection.
	 * To render an uncontrolled calendar, use `defaultValue` instead.
	 */
	value?: Date | null;
	/** Event handler called when the selected date changes. */
	onValueChange?: OnValueChangeHandler< Date | null >;
	/** The initially selected date (uncontrolled). */
	defaultValue?: Date;
}

export interface RangeProps {
	/**
	 * When `true`, the range will reset when including a disabled day.
	 */
	excludeDisabled?: boolean;
	/**
	 * When `true`, clicking a day starts a new range if there is no current start
	 * date or if a range is already complete. In those cases, the clicked day
	 * becomes the start of the new range. When `required` is `false`, clicking
	 * the same day of a single-day range clears the selection.
	 * @default true
	 */
	resetOnSelect?: boolean;
	/**
	 * The minimum number of nights to include in the range.
	 */
	min?: number;
	/**
	 * The maximum number of nights to include in the range.
	 */
	max?: number;
	/**
	 * The selected range (controlled). Use `null` when there is no selection.
	 * To render an uncontrolled calendar, use `defaultValue` instead.
	 */
	value?: DateRange | null;
	/** Event handler called when the selected range changes. */
	onValueChange?: OnValueChangeHandler< DateRange | null >;
	/** The initially selected range (uncontrolled). */
	defaultValue?: DateRange;
}

export type CalendarProps = BaseProps & SingleProps;
export type RangeCalendarProps = BaseProps & RangeProps;
