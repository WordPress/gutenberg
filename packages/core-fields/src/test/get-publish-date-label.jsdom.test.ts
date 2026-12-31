import { describe, expect, it, vi } from 'vitest';
import { getSettings, setSettings } from '@wordpress/date';
import {
	getFullPublishDateLabel,
	getPublishDateLabel,
} from '../post_type_supports/publish_date/get-publish-date-label';

vi.hoisted( () => globalThis.wpVitest.mockMatchMedia() );

describe( 'getFullPublishDateLabel', () => {
	it( 'should show a date', () => {
		const label = getFullPublishDateLabel( '2022-04-28T15:30:00' );
		expect( label ).toBe( 'April 28, 2022 3:30\xa0pm UTC+0' );
	} );

	it( "should show site's timezone abbr", () => {
		const settings = getSettings();

		setSettings( {
			...settings,
			timezone: {
				...settings.timezone,
				offset: 10,
				string: 'Australia/Sydney',
				abbr: 'AEST',
			},
		} );

		const label = getFullPublishDateLabel( '2022-04-28T15:30:00' );

		// Reset date settings before potential failure of the expectation.
		setSettings( settings );

		expect( label ).toBe( 'April 28, 2022 3:30\xa0pm AEST' );
	} );

	it( "should show site's timezone abbr on the date after a DST change", () => {
		const settings = getSettings();

		// The settings were loaded in summer, when London is at UTC+1.
		setSettings( {
			...settings,
			timezone: {
				...settings.timezone,
				offset: 1,
				string: 'Europe/London',
				abbr: 'BST',
			},
		} );

		const label = getFullPublishDateLabel( '2022-12-01T15:30:00' );

		// Reset date settings before potential failure of the expectation.
		setSettings( settings );

		expect( label ).toBe( 'December 1, 2022 3:30\xa0pm GMT' );
	} );

	it( "should show site's timezone offset", () => {
		const settings = getSettings();

		setSettings( {
			...settings,
			timezone: {
				...settings.timezone,
				abbr: '',
				offsetFormatted: '10',
			},
		} );

		const label = getFullPublishDateLabel( '2022-04-28T15:30:00' );

		// Reset date settings before potential failure of the expectation.
		setSettings( settings );

		expect( label ).toBe( 'April 28, 2022 3:30\xa0pm UTC+10' );
	} );
} );

describe( 'getPublishDateLabel', () => {
	it( 'should show the post will be published immediately if no publish date is set', () => {
		const label = getPublishDateLabel( undefined );
		expect( label ).toBe( 'Immediately' );
	} );

	it( 'should show the post will be published immediately if it has a floating date', () => {
		const label = getPublishDateLabel( '2022-04-28T15:30:00', {
			isFloating: true,
		} );
		expect( label ).toBe( 'Immediately' );
	} );

	it( "should show full date if user timezone does not equal site's timezone", () => {
		const now = new Date( '2022-04-28T13:00:00.000Z' );
		vi.spyOn( now, 'getTimezoneOffset' ).mockImplementationOnce(
			() => 10 * -60 // UTC+10
		);

		const label = getPublishDateLabel( '2022-04-28T15:30:00', { now } );
		expect( label ).toBe( 'April 28, 2022 3:30\xa0pm UTC+0' );
	} );

	it( "should show today if date is same day as now and user timezone equals site's timezone", () => {
		const settings = getSettings();

		setSettings( {
			...settings,
			timezone: { ...settings.timezone, offset: 10 },
		} );

		const now = new Date( '2022-04-28T03:00:00.000Z' );
		// The user is in UTC+10.
		vi.spyOn( Date.prototype, 'getTimezoneOffset' ).mockReturnValue(
			10 * -60
		);

		const label = getPublishDateLabel( '2022-04-28T15:30:00', { now } );

		// Reset date settings before potential failure of the expectation.
		setSettings( settings );

		expect( label ).toBe( 'Today at 3:30\xa0pm' );
	} );

	it( "should show tomorrow if date is same day as now + 1 day and user timezone equals site's timezone", () => {
		const settings = getSettings();

		setSettings( {
			...settings,
			timezone: { ...settings.timezone, offset: 10 },
		} );

		const now = new Date( '2022-04-28T03:00:00.000Z' );
		// The user is in UTC+10.
		vi.spyOn( Date.prototype, 'getTimezoneOffset' ).mockReturnValue(
			10 * -60
		);

		const label = getPublishDateLabel( '2022-04-29T15:30:00', { now } );

		// Reset date settings before potential failure of the expectation.
		setSettings( settings );

		expect( label ).toBe( 'Tomorrow at 3:30\xa0pm' );
	} );

	it( "should show full date if user timezone only shares site's offset until a DST change", () => {
		const settings = getSettings();

		// The user is in UTC and the site in London. Both are at UTC+0 until
		// London moves to summer time at 01:00 UTC on March 27, 2022.
		setSettings( {
			...settings,
			timezone: {
				...settings.timezone,
				offset: 0,
				string: 'Europe/London',
				abbr: 'GMT',
			},
		} );

		// Saturday, March 26, 11:30 pm in both timezones.
		const now = new Date( '2022-03-26T23:30:00.000Z' );

		// Monday, March 28, 12:30 am in London: two days later, not tomorrow.
		const label = getPublishDateLabel( '2022-03-28T00:30:00', { now } );

		// Reset date settings before potential failure of the expectation.
		setSettings( settings );

		expect( label ).toBe( 'March 28, 2022 12:30\xa0am BST' );
	} );

	it( "should show tomorrow if user timezone has site's offset now and on the date", () => {
		const settings = getSettings();

		// The user is in UTC and the site in London, both at UTC+0 in winter.
		setSettings( {
			...settings,
			timezone: {
				...settings.timezone,
				offset: 0,
				string: 'Europe/London',
				abbr: 'GMT',
			},
		} );

		const now = new Date( '2022-01-27T03:00:00.000Z' );

		const label = getPublishDateLabel( '2022-01-28T15:30:00', { now } );

		// Reset date settings before potential failure of the expectation.
		setSettings( settings );

		expect( label ).toBe( 'Tomorrow at 3:30\xa0pm' );
	} );

	it( "should hide year if date is same year as now and user timezone equals site's timezone", () => {
		const settings = getSettings();

		setSettings( {
			...settings,
			timezone: { ...settings.timezone, offset: 10 },
		} );

		const now = new Date( '2022-04-28T03:00:00.000Z' );
		// The user is in UTC+10.
		vi.spyOn( Date.prototype, 'getTimezoneOffset' ).mockReturnValue(
			10 * -60
		);

		const label = getPublishDateLabel( '2022-12-25T15:30:00', { now } );

		// Reset date settings before potential failure of the expectation.
		setSettings( settings );

		expect( label ).toBe( 'December 25 3:30\xa0pm' );
	} );

	it( "should show year if date is not same year as now and user timezone equals site's timezone", () => {
		const settings = getSettings();

		setSettings( {
			...settings,
			timezone: { ...settings.timezone, offset: 10 },
		} );

		const now = new Date( '2022-04-28T03:00:00.000Z' );
		// The user is in UTC+10.
		vi.spyOn( Date.prototype, 'getTimezoneOffset' ).mockReturnValue(
			10 * -60
		);

		const label = getPublishDateLabel( '2023-04-28T15:30:00', { now } );

		// Reset date settings before potential failure of the expectation.
		setSettings( settings );

		expect( label ).toBe( 'April 28, 2023 3:30\xa0pm' );
	} );
} );
