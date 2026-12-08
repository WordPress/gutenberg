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
		expect( label ).toBe( 'April 28, 2022 3:30 pm UTC+0' );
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

		expect( label ).toBe( 'April 28, 2022 3:30 pm AEST' );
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

		expect( label ).toBe( 'April 28, 2022 3:30 pm UTC+10' );
	} );

	it( "should use the site's custom date and time formats", () => {
		const settings = getSettings();

		setSettings( {
			...settings,
			formats: {
				...settings.formats,
				date: 'j F Y',
				time: 'H:i',
			},
		} );

		const label = getFullPublishDateLabel( '2022-04-28T15:30:00' );

		// Reset date settings before potential failure of the expectation.
		setSettings( settings );

		expect( label ).toBe( '28 April 2022 15:30 UTC+0' );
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
		expect( label ).toBe( 'April 28, 2022 3:30 pm UTC+0' );
	} );

	it( "should show today if date is same day as now and user timezone equals site's timezone", () => {
		const settings = getSettings();

		setSettings( {
			...settings,
			timezone: { ...settings.timezone, offset: 10 },
		} );

		const now = new Date( '2022-04-28T03:00:00.000Z' );
		vi.spyOn( now, 'getTimezoneOffset' ).mockImplementationOnce(
			() => 10 * -60 // UTC+10
		);

		const label = getPublishDateLabel( '2022-04-28T15:30:00', { now } );

		// Reset date settings before potential failure of the expectation.
		setSettings( settings );

		expect( label ).toBe( 'Today at 3:30 pm' );
	} );

	it( "should show tomorrow if date is same day as now + 1 day and user timezone equals site's timezone", () => {
		const settings = getSettings();

		setSettings( {
			...settings,
			timezone: { ...settings.timezone, offset: 10 },
		} );

		const now = new Date( '2022-04-28T03:00:00.000Z' );
		vi.spyOn( now, 'getTimezoneOffset' ).mockImplementationOnce(
			() => 10 * -60 // UTC+10
		);

		const label = getPublishDateLabel( '2022-04-29T15:30:00', { now } );

		// Reset date settings before potential failure of the expectation.
		setSettings( settings );

		expect( label ).toBe( 'Tomorrow at 3:30 pm' );
	} );

	it( "should show full date and time if date is same year as now and user timezone equals site's timezone", () => {
		const settings = getSettings();

		setSettings( {
			...settings,
			timezone: { ...settings.timezone, offset: 10 },
		} );

		const now = new Date( '2022-04-28T03:00:00.000Z' );
		vi.spyOn( now, 'getTimezoneOffset' ).mockImplementationOnce(
			() => 10 * -60 // UTC+10
		);

		const label = getPublishDateLabel( '2022-12-25T15:30:00', { now } );

		// Reset date settings before potential failure of the expectation.
		setSettings( settings );

		expect( label ).toBe( 'December 25, 2022 3:30 pm' );
	} );

	it( "should show year if date is not same year as now and user timezone equals site's timezone", () => {
		const settings = getSettings();

		setSettings( {
			...settings,
			timezone: { ...settings.timezone, offset: 10 },
		} );

		const now = new Date( '2022-04-28T03:00:00.000Z' );
		vi.spyOn( now, 'getTimezoneOffset' ).mockImplementationOnce(
			() => 10 * -60 // UTC+10
		);

		const label = getPublishDateLabel( '2023-04-28T15:30:00', { now } );

		// Reset date settings before potential failure of the expectation.
		setSettings( settings );

		expect( label ).toBe( 'April 28, 2023 3:30 pm' );
	} );

	it( "should use the site's custom date and time formats", () => {
		const settings = getSettings();

		setSettings( {
			...settings,
			formats: {
				...settings.formats,
				date: 'j F Y',
				time: 'H:i',
			},
			timezone: { ...settings.timezone, offset: 10 },
		} );

		const now = new Date( '2022-04-28T03:00:00.000Z' );
		vi.spyOn( now, 'getTimezoneOffset' ).mockImplementation(
			() => 10 * -60 // UTC+10
		);

		const todayLabel = getPublishDateLabel( '2022-04-28T15:30:00', {
			now,
		} );
		const tomorrowLabel = getPublishDateLabel( '2022-04-29T15:30:00', {
			now,
		} );
		const sameYearLabel = getPublishDateLabel( '2022-12-25T15:30:00', {
			now,
		} );
		const nextYearLabel = getPublishDateLabel( '2023-04-28T15:30:00', {
			now,
		} );

		// Reset date settings before potential failure of the expectations.
		setSettings( settings );

		expect( todayLabel ).toBe( 'Today at 15:30' );
		expect( tomorrowLabel ).toBe( 'Tomorrow at 15:30' );
		expect( sameYearLabel ).toBe( '25 December 2022 15:30' );
		expect( nextYearLabel ).toBe( '28 April 2023 15:30' );
	} );
} );
