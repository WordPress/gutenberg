import { fn } from 'storybook/test';
import { TZDate } from '@daypicker/react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, useEffect } from '@wordpress/element';
import { Calendar } from '../index';
import {
	toDate,
	SHARED_ARG_TYPES,
	DISABLED_DATES_SAMPLE,
	firstDayOfNextMonth,
} from './shared';

const meta: Meta< typeof Calendar > = {
	tags: [ 'manifest' ],
	title: 'Components/@wordpress-ui/Calendar/Calendar',
	id: 'design-system-components-calendar-calendar',
	component: Calendar,
	parameters: {
		componentStatus: {
			status: 'recommended',
			whereUsed: 'global',
		},
	},
	render: ( { endMonth, ...args } ) => (
		<Calendar { ...args } endMonth={ toDate( endMonth ) } />
	),
	argTypes: SHARED_ARG_TYPES,
	args: {
		onMonthChange: fn(),
		onValueChange: fn(),
	},
};
export default meta;

type Story = StoryObj< typeof Calendar >;

export const Default: Story = {};

/**
 * Resize the container or change `numberOfMonths` to try the fluid layout.
 * The container scrolls when it becomes narrower than one month's minimum.
 * The current month keeps the today marker visible at every width.
 */
export const FluidWidth: Story = {
	decorators: [
		( Story ) => (
			<div
				style={ {
					width: '100%',
					resize: 'horizontal',
					overflow: 'auto',
					outline:
						'1px solid var(--wpds-color-stroke-surface-neutral)',
				} }
			>
				<Story />
			</div>
		),
	],
	args: {
		defaultMonth: new Date(),
	},
};

/**
 * The `disabled` prop takes a matcher, or an array of matchers. This story
 * combines a date, `after`, `before`, an interval, a range, `dayOfWeek`, and a
 * function. The "Disabling Days" section of the usage guidelines shows every
 * matcher shape.
 */
export const DisabledDates: Story = {
	args: {
		disabled: DISABLED_DATES_SAMPLE,
	},
};

export const WithSelectedDateAndMonth: Story = {
	args: {
		defaultValue: firstDayOfNextMonth,
		defaultMonth: firstDayOfNextMonth,
	},
};

/**
 * Shows days from adjacent months in the grid. Outside days use a lighter style
 * and are still interactive. Use `fixedWeeks` to keep the grid height constant.
 */
export const WithOutsideDays: Story = {
	args: {
		showOutsideDays: true,
		fixedWeeks: true,
	},
};

/**
 * When working with time zones, use the `TZDate` object from the
 * [`@date-fns/tz`](https://www.npmjs.com/package/@date-fns/tz) package instead
 * of the native `Date` object.
 */
export const WithTimeZone: Story = {
	render: function CalendarWithTimeZone( { endMonth, ...args } ) {
		const [ selected, setSelected ] = useState< TZDate | null >( null );

		useEffect( () => {
			setSelected(
				// Select one week from today every time the time zone changes.
				new TZDate(
					new Date().setDate( new Date().getDate() + 7 ),
					args.timeZone
				)
			);
		}, [ args.timeZone ] );

		return (
			<>
				<Calendar
					{ ...args }
					endMonth={ toDate( endMonth ) }
					value={ selected }
					onValueChange={ ( selectedDate, ...rest ) => {
						setSelected(
							selectedDate
								? new TZDate( selectedDate, args.timeZone )
								: null
						);
						args.onValueChange?.( selectedDate, ...rest );
					} }
					disabled={ [
						{
							// Disable any date before today
							before: new TZDate( new Date(), args.timeZone ),
						},
					] }
				/>

				<p>
					Calendar set to { args.timeZone ?? 'current' } timezone,
					disabling selection for all dates before today, and starting
					with a default date of 1 week from today.
				</p>
			</>
		);
	},
	args: {
		timeZone: 'Pacific/Auckland',
	},
	argTypes: {
		value: {
			control: false,
		},
		defaultValue: {
			control: false,
		},
		disabled: {
			control: false,
		},
	},
};
