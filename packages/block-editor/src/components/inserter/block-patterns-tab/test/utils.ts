import { describe, expect, it } from 'vitest';
import {
	getPatternSources,
	isPatternInSource,
	ALL_SOURCES,
	INSERTER_PATTERN_TYPES,
	INSERTER_SYNC_TYPES,
	MY_PATTERNS_SOURCE,
} from '../utils';
import type { BlockPattern } from '../../../../store/types';

const pattern = ( props: Partial< BlockPattern > & { name: string } ) =>
	( { content: '', ...props } ) as BlockPattern;

// A theme, a plugin, the Pattern Directory and the site itself, each with a
// pattern of its own.
const themeHero = pattern( { name: 'theme/hero', source: 'theme' } );
const pluginPricing = pattern( {
	name: 'my-plugin/pricing',
	source: 'plugin',
} );
const directoryGallery = pattern( {
	name: 'core/gallery',
	source: 'pattern-directory/core',
} );
const unsyncedSitePattern = pattern( {
	name: 'core/block/12',
	type: INSERTER_PATTERN_TYPES.user,
	source: 'user',
	syncStatus: 'unsynced',
} );
// A pattern the current user made on the site, synced.
const syncedSitePattern = pattern( {
	name: 'core/block/13',
	type: INSERTER_PATTERN_TYPES.user,
	source: 'user',
	syncStatus: '',
	isCurrentUserPattern: true,
} );

describe( 'getPatternSources', () => {
	it( 'offers every source together first, then from the closest to the farthest', () => {
		expect(
			getPatternSources( [
				directoryGallery,
				themeHero,
				unsyncedSitePattern,
				syncedSitePattern,
			] )
		).toEqual( [
			ALL_SOURCES,
			MY_PATTERNS_SOURCE,
			INSERTER_PATTERN_TYPES.user,
			INSERTER_PATTERN_TYPES.theme,
			INSERTER_PATTERN_TYPES.directory,
		] );
	} );

	it( 'leaves out a source without patterns', () => {
		expect( getPatternSources( [ themeHero, directoryGallery ] ) ).toEqual(
			[
				ALL_SOURCES,
				INSERTER_PATTERN_TYPES.theme,
				INSERTER_PATTERN_TYPES.directory,
			]
		);
		expect( getPatternSources( [] ) ).toEqual( [] );
	} );

	it( 'leaves out "All sources" while patterns come from a single place', () => {
		expect( getPatternSources( [ themeHero, pluginPricing ] ) ).toEqual( [
			INSERTER_PATTERN_TYPES.theme,
		] );
	} );

	it( 'leaves out the patterns of the current user when they are all the patterns of the site', () => {
		expect( getPatternSources( [ themeHero, syncedSitePattern ] ) ).toEqual(
			[
				ALL_SOURCES,
				INSERTER_PATTERN_TYPES.user,
				INSERTER_PATTERN_TYPES.theme,
			]
		);
	} );

	it( 'leaves out the patterns of the current user when there are none, or the user is not known', () => {
		expect(
			getPatternSources( [ themeHero, unsyncedSitePattern ] )
		).toEqual( [
			ALL_SOURCES,
			INSERTER_PATTERN_TYPES.user,
			INSERTER_PATTERN_TYPES.theme,
		] );
	} );
} );

describe( 'isPatternInSource', () => {
	it( 'keeps each pattern in the source it comes from', () => {
		const inSource = ( source: string ) =>
			[
				themeHero,
				pluginPricing,
				directoryGallery,
				unsyncedSitePattern,
				syncedSitePattern,
			]
				.filter( ( item ) => isPatternInSource( item, source ) )
				.map( ( { name } ) => name );

		expect( inSource( INSERTER_PATTERN_TYPES.directory ) ).toEqual( [
			'core/gallery',
		] );
		expect( inSource( INSERTER_PATTERN_TYPES.theme ) ).toEqual( [
			'theme/hero',
			'my-plugin/pricing',
		] );
		expect( inSource( INSERTER_PATTERN_TYPES.user ) ).toEqual( [
			'core/block/12',
			'core/block/13',
		] );
	} );

	it( "keeps every pattern in all sources, and only the current user's in theirs", () => {
		const all = [
			themeHero,
			directoryGallery,
			unsyncedSitePattern,
			syncedSitePattern,
		];
		expect(
			all.filter( ( item ) => isPatternInSource( item, ALL_SOURCES ) )
		).toHaveLength( 4 );
		expect(
			all
				.filter( ( item ) =>
					isPatternInSource( item, MY_PATTERNS_SOURCE )
				)
				.map( ( { name } ) => name )
		).toEqual( [ 'core/block/13' ] );
	} );

	it( 'narrows the patterns of the site down to the synced or the not synced ones', () => {
		const inType = ( syncFilter: string ) =>
			[ unsyncedSitePattern, syncedSitePattern ]
				.filter( ( item ) =>
					isPatternInSource(
						item,
						INSERTER_PATTERN_TYPES.user,
						syncFilter
					)
				)
				.map( ( { name } ) => name );

		expect( inType( INSERTER_SYNC_TYPES.full ) ).toEqual( [
			'core/block/13',
		] );
		expect( inType( INSERTER_SYNC_TYPES.unsynced ) ).toEqual( [
			'core/block/12',
		] );
	} );
} );
