import { describe, expect, it } from 'vitest';
import { getMediaSelection, getMediaSources, LIBRARY_SOURCE } from '../sources';
import type { MediaCategory, MediaType } from '../types';

const category = ( name: string, mediaType: MediaType, label = name ) =>
	( {
		name,
		label,
		mediaType,
		labels: { name: label },
		fetch: async () => [],
	} ) as unknown as MediaCategory;

// What core registers, in its order: the post's attachments, the media
// library's three categories and Openverse. A plugin adds one more.
const attachedImages = category(
	'attached-images',
	'image',
	'Attached images'
);
const images = category( 'images', 'image', 'Images' );
const videos = category( 'videos', 'video', 'Videos' );
const audio = category( 'audio', 'audio', 'Audio' );
const openverse = category( 'openverse', 'image', 'Openverse' );
const plugin = category( 'my-plugin', 'image', 'My plugin' );

const allCategories = [
	attachedImages,
	images,
	videos,
	audio,
	openverse,
	plugin,
];

describe( 'getMediaSources', () => {
	it( 'groups the library categories, with the media library first', () => {
		const sources = getMediaSources( allCategories );

		expect( sources.map( ( { name } ) => name ) ).toEqual( [
			LIBRARY_SOURCE,
			'attached-media',
			'openverse',
			'my-plugin',
		] );
		expect( sources[ 0 ].categories ).toEqual( {
			image: images,
			video: videos,
			audio,
		} );
	} );

	it( 'names the attachments "Attached media" and keeps other labels', () => {
		const sources = getMediaSources( allCategories );

		expect( sources.map( ( { label } ) => label ) ).toEqual( [
			'Media library',
			'Attached media',
			'Openverse',
			'My plugin',
		] );
	} );

	it( 'leaves out the media library when none of its categories is available', () => {
		const sources = getMediaSources( [ attachedImages, openverse ] );

		expect( sources.map( ( { name } ) => name ) ).toEqual( [
			'attached-media',
			'openverse',
		] );
	} );
} );

describe( 'getMediaSelection', () => {
	const sources = getMediaSources( allCategories );

	it( 'offers the media types that some source has, in a fixed order', () => {
		expect(
			getMediaSelection( sources, 'image', LIBRARY_SOURCE ).mediaTypes
		).toEqual( [
			{ value: 'image', label: 'Images' },
			{ value: 'video', label: 'Videos' },
			{ value: 'audio', label: 'Audio' },
		] );
		expect(
			getMediaSelection(
				getMediaSources( [ images, openverse ] ),
				'image',
				LIBRARY_SOURCE
			).mediaTypes
		).toEqual( [ { value: 'image', label: 'Images' } ] );
	} );

	it( 'combines the media type and the source into one category', () => {
		expect(
			getMediaSelection( sources, 'audio', LIBRARY_SOURCE ).category
		).toBe( audio );
		expect(
			getMediaSelection( sources, 'image', 'attached-media' ).category
		).toBe( attachedImages );
		expect(
			getMediaSelection( sources, 'image', 'openverse' ).category
		).toBe( openverse );
	} );

	it( 'lists every source, and disables the ones without the media type', () => {
		expect(
			getMediaSelection( sources, 'image', LIBRARY_SOURCE ).sourceOptions
		).toEqual( [
			{ name: LIBRARY_SOURCE, label: 'Media library', disabled: false },
			{
				name: 'attached-media',
				label: 'Attached media',
				disabled: false,
			},
			{ name: 'openverse', label: 'Openverse', disabled: false },
			{ name: 'my-plugin', label: 'My plugin', disabled: false },
		] );
		expect(
			getMediaSelection( sources, 'audio', LIBRARY_SOURCE ).sourceOptions
		).toEqual( [
			{ name: LIBRARY_SOURCE, label: 'Media library', disabled: false },
			{ name: 'attached-media', label: 'Attached media', disabled: true },
			{ name: 'openverse', label: 'Openverse', disabled: true },
			{ name: 'my-plugin', label: 'My plugin', disabled: true },
		] );
	} );

	it( 'falls back to an available source when the chosen one lacks the media type', () => {
		const selection = getMediaSelection(
			sources,
			'audio',
			'attached-media'
		);

		expect( selection.source?.name ).toBe( LIBRARY_SOURCE );
		expect( selection.category ).toBe( audio );
	} );

	it( 'falls back to the first media type when the chosen one is gone', () => {
		const selection = getMediaSelection(
			getMediaSources( [ images, openverse ] ),
			'audio',
			'openverse'
		);

		expect( selection.source?.name ).toBe( 'openverse' );
		expect( selection.category ).toBe( openverse );
	} );

	it( 'browses nothing when there are no sources', () => {
		const selection = getMediaSelection( [], 'image', LIBRARY_SOURCE );

		expect( selection.mediaTypes ).toEqual( [] );
		expect( selection.sourceOptions ).toEqual( [] );
		expect( selection.source ).toBeUndefined();
		expect( selection.category ).toBeUndefined();
	} );
} );
