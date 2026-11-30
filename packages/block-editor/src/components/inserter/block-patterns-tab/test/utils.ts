import { describe, expect, it } from 'vitest';
import {
	getPatternSources,
	isPatternInSource,
	INSERTER_PATTERN_TYPES,
	INSERTER_SYNC_TYPES,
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
const syncedSitePattern = pattern( {
	name: 'core/block/13',
	type: INSERTER_PATTERN_TYPES.user,
	source: 'user',
	syncStatus: '',
} );

describe( 'getPatternSources', () => {
	it( 'offers the sources in a fixed order, from the farthest to the closest', () => {
		expect(
			getPatternSources( [
				unsyncedSitePattern,
				themeHero,
				directoryGallery,
			] )
		).toEqual( [
			INSERTER_PATTERN_TYPES.directory,
			INSERTER_PATTERN_TYPES.theme,
			INSERTER_PATTERN_TYPES.user,
		] );
	} );

	it( 'leaves out a source without patterns', () => {
		expect( getPatternSources( [ themeHero ] ) ).toEqual( [
			INSERTER_PATTERN_TYPES.theme,
		] );
		expect( getPatternSources( [] ) ).toEqual( [] );
	} );

	it( 'counts the patterns a plugin registers as the theme and plugins source', () => {
		expect( getPatternSources( [ pluginPricing ] ) ).toEqual( [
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
