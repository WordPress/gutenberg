import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
	createBlock,
	getBlockTypes,
	getPossibleBlockTransformations,
	registerBlockType,
	switchToBlockType,
	unregisterBlockType,
} from '@wordpress/blocks';
import type { BlockConfiguration } from '@wordpress/blocks';
import {
	metadata as galleryMetadata,
	settings as gallerySettings,
} from '../index';
import {
	metadata as groupMetadata,
	settings as groupSettings,
} from '../../group';
import { ATTACHED_MEDIA } from '../dynamic-source';

describe( 'transforms', () => {
	beforeAll( () => {
		registerBlockType(
			galleryMetadata as BlockConfiguration,
			gallerySettings as Partial< BlockConfiguration >
		);
		registerBlockType(
			groupMetadata as BlockConfiguration,
			groupSettings as Partial< BlockConfiguration >
		);
		registerBlockType( 'core/image', {
			apiVersion: 3,
			attributes: {
				url: {
					type: 'string',
				},
				alt: {
					type: 'string',
				},
				caption: {
					type: 'rich-text',
				},
				id: {
					type: 'number',
				},
				sizeSlug: {
					type: 'string',
				},
				align: {
					type: 'string',
				},
			},
			save: () => null,
			category: 'media',
			title: 'Image',
		} );
		registerBlockType( 'core/video', {
			apiVersion: 3,
			attributes: {
				src: {
					type: 'string',
				},
				id: {
					type: 'number',
				},
				align: {
					type: 'string',
				},
			},
			save: () => null,
			category: 'media',
			title: 'Video',
		} );
	} );

	it( 'transforms Gallery to Image blocks, keeping its videos as Video blocks', () => {
		const gallery = createBlock( 'core/gallery', { align: 'wide' }, [
			createBlock( 'core/image', {
				id: 1,
				url: 'https://example.com/1.jpg',
			} ),
			createBlock( 'core/video', {
				id: 2,
				src: 'https://example.com/2.mp4',
			} ),
		] );

		const blocks = switchToBlockType( gallery, 'core/image' );

		expect(
			blocks?.map( ( { name, attributes } ) => [
				name,
				attributes.id,
				attributes.align,
			] )
		).toEqual( [
			[ 'core/image', 1, 'wide' ],
			[ 'core/video', 2, 'wide' ],
		] );
		expect( blocks?.[ 1 ].attributes.src ).toBe(
			'https://example.com/2.mp4'
		);
	} );

	it( 'offers no transform to Image for a gallery of videos only', () => {
		const gallery = createBlock( 'core/gallery', {}, [
			createBlock( 'core/video', {
				id: 2,
				src: 'https://example.com/2.mp4',
			} ),
		] );

		expect(
			getPossibleBlockTransformations( [ gallery ] ).map(
				( { name } ) => name
			)
		).not.toContain( 'core/image' );
	} );

	afterAll( () => {
		getBlockTypes().forEach( ( block ) => {
			unregisterBlockType( block.name );
		} );
	} );

	it( 'transforms Gallery to the Grid variation of Group with images as direct children', () => {
		const firstImage = createBlock( 'core/image', {
			url: 'https://example.com/one.jpg',
			alt: 'One',
			id: 1,
			sizeSlug: 'large',
		} );
		const secondImage = createBlock( 'core/image', {
			url: 'https://example.com/two.jpg',
			alt: 'Two',
			id: 2,
			sizeSlug: 'large',
		} );
		const block = createBlock(
			'core/gallery',
			{
				align: 'wide',
				caption: 'Gallery caption',
				columns: 2,
				imageCrop: false,
			},
			[ firstImage, secondImage ]
		);

		const transformedBlocks = switchToBlockType(
			block,
			'core/group',
			'group-grid'
		);

		expect( transformedBlocks![ 0 ] ).toMatchObject( {
			name: 'core/group',
			attributes: {
				align: 'wide',
				layout: { type: 'grid', columnCount: 2 },
			},
		} );
		expect( transformedBlocks![ 0 ].attributes ).not.toHaveProperty(
			'caption'
		);
		expect( transformedBlocks![ 0 ].attributes ).not.toHaveProperty(
			'columns'
		);
		expect( transformedBlocks![ 0 ].attributes ).not.toHaveProperty(
			'imageCrop'
		);
		expect( transformedBlocks![ 0 ].innerBlocks ).toHaveLength( 2 );
		expect( transformedBlocks![ 0 ].innerBlocks[ 0 ] ).toMatchObject( {
			name: 'core/image',
			attributes: {
				url: 'https://example.com/one.jpg',
				alt: 'One',
				id: 1,
				sizeSlug: 'large',
			},
		} );
		expect( transformedBlocks![ 0 ].innerBlocks[ 1 ] ).toMatchObject( {
			name: 'core/image',
			attributes: {
				url: 'https://example.com/two.jpg',
				alt: 'Two',
				id: 2,
				sizeSlug: 'large',
			},
		} );
		expect( transformedBlocks![ 0 ].innerBlocks[ 0 ].clientId ).not.toBe(
			firstImage.clientId
		);
		expect( transformedBlocks![ 0 ].innerBlocks[ 1 ].clientId ).not.toBe(
			secondImage.clientId
		);
	} );

	it( 'transforms Gallery to the Grid variation of Group with the default gallery column count', () => {
		const block = createBlock( 'core/gallery', {}, [
			createBlock( 'core/image', {
				url: 'https://example.com/one.jpg',
			} ),
			createBlock( 'core/image', {
				url: 'https://example.com/two.jpg',
			} ),
		] );

		const transformedBlocks = switchToBlockType(
			block,
			'core/group',
			'group-grid'
		);

		expect( transformedBlocks![ 0 ] ).toMatchObject( {
			name: 'core/group',
			attributes: {
				layout: { type: 'grid', columnCount: 2 },
			},
		} );
	} );
	it( 'transforms an empty static Gallery to the Grid variation of Group', () => {
		const block = createBlock( 'core/gallery', {}, [] );

		const transformedBlocks = switchToBlockType(
			block,
			'core/group',
			'group-grid'
		);

		expect( transformedBlocks![ 0 ] ).toMatchObject( {
			name: 'core/group',
			attributes: { layout: { type: 'grid' } },
		} );
	} );

	describe( 'dynamic mode', () => {
		const createDynamicGallery = () =>
			createBlock(
				'core/gallery',
				{ dynamicContent: { source: ATTACHED_MEDIA } },
				[]
			);

		it( 'does not transform a dynamic Gallery to the Grid variation of Group', () => {
			expect(
				switchToBlockType(
					createDynamicGallery(),
					'core/group',
					'group-grid'
				)
			).toBeNull();
		} );

		it( 'does not transform a dynamic Gallery to Image', () => {
			expect(
				switchToBlockType( createDynamicGallery(), 'core/image' )
			).toBeNull();
		} );

		it( 'does not offer the Image or Grid transforms for a dynamic Gallery', () => {
			const transformations = getPossibleBlockTransformations( [
				createDynamicGallery(),
			] );

			expect(
				transformations.find( ( { name } ) => name === 'core/image' )
			).toBeUndefined();
			expect(
				transformations.find(
					( { name, variationName } ) =>
						name === 'core/group' && variationName === 'group-grid'
				)
			).toBeUndefined();
		} );
	} );
} );
