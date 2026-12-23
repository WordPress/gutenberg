import { cloneBlock, createBlock } from '@wordpress/blocks';
import type { Block, BlockConfiguration } from '@wordpress/blocks';
import { createBlobURL } from '@wordpress/blob';
import { addFilter } from '@wordpress/hooks';
import {
	LINK_DESTINATION_ATTACHMENT,
	LINK_DESTINATION_NONE,
	LINK_DESTINATION_MEDIA,
} from './constants';
import {
	defaultColumnsNumber,
	isGalleryFlexLayout,
	isImageBlock,
} from './shared';
import type {
	GalleryAttributes,
	GalleryImageBlockAttributes,
	GalleryLayout,
} from './types';

const parseShortcodeIds = ( ids?: string ) => {
	if ( ! ids ) {
		return [];
	}

	return ids.split( ',' ).map( ( id ) => parseInt( id, 10 ) );
};

const cloneInnerBlocks = ( innerBlocks: Block[] ): Block[] =>
	innerBlocks.map( ( innerBlock ) =>
		createBlock(
			innerBlock.name,
			innerBlock.attributes,
			cloneInnerBlocks( innerBlock.innerBlocks || [] )
		)
	);

/**
 * Third party block plugins don't have an easy way to detect if the
 * innerBlocks version of the Gallery is running when they run a
 * 3rdPartyBlock -> GalleryBlock transform so this transform filter
 * will handle this. Once the innerBlocks version is the default
 * in a core release, this could be deprecated and removed after
 * plugin authors have been given time to update transforms.
 *
 * @param block The transformed block.
 * @return The transformed block.
 */
function updateThirdPartyTransformToGallery(
	block: Block< GalleryAttributes >
) {
	if (
		block.name === 'core/gallery' &&
		block.attributes?.images.length > 0
	) {
		const innerBlocks = block.attributes.images.map(
			( { url, id, alt } ) => {
				return createBlock( 'core/image', {
					url,
					id: id ? parseInt( id, 10 ) : null,
					alt,
					sizeSlug: block.attributes.sizeSlug,
					linkDestination: block.attributes.linkDestination,
				} );
			}
		);

		delete ( block.attributes as Partial< GalleryAttributes > ).ids;
		delete ( block.attributes as Partial< GalleryAttributes > ).images;
		block.innerBlocks = innerBlocks;
	}

	return block;
}
addFilter(
	'blocks.switchToBlockType.transformedBlock',
	'core/gallery/update-third-party-transform-to',
	updateThirdPartyTransformToGallery as ( ...args: unknown[] ) => unknown
);

/**
 * Third party block plugins don't have an easy way to detect if the
 * innerBlocks version of the Gallery is running when they run a
 * GalleryBlock -> 3rdPartyBlock transform so this transform filter
 * will handle this. Once the innerBlocks version is the default
 * in a core release, this could be deprecated and removed after
 * plugin authors have been given time to update transforms.
 *
 * @param toBlock    The block to transform to.
 * @param fromBlocks The blocks to transform from.
 * @return The transformed block.
 */
function updateThirdPartyTransformFromGallery(
	toBlock: Block,
	fromBlocks: Block | Block[]
) {
	const from = Array.isArray( fromBlocks ) ? fromBlocks : [ fromBlocks ];
	const galleryBlock = from.find(
		( transformedBlock ) =>
			transformedBlock.name === 'core/gallery' &&
			transformedBlock.innerBlocks.length > 0 &&
			! (
				( transformedBlock.attributes as GalleryAttributes ).images
					?.length > 0
			) &&
			! toBlock.name.includes( 'core/' )
	);

	if ( galleryBlock ) {
		const images = galleryBlock.innerBlocks.map(
			( { attributes: { url, id, alt } } ) => ( {
				url,
				id: id ? parseInt( id as string, 10 ) : null,
				alt,
			} )
		);
		const ids = images.map( ( { id } ) => id );
		galleryBlock.attributes.images = images;
		galleryBlock.attributes.ids = ids;
	}

	return toBlock;
}
addFilter(
	'blocks.switchToBlockType.transformedBlock',
	'core/gallery/update-third-party-transform-from',
	updateThirdPartyTransformFromGallery as ( ...args: unknown[] ) => unknown
);

// Flex keeps the Grid settings so switching back to Grid restores them.
const layoutVariationTransform = (
	variationName: string,
	type: string,
	isActive: ( layout?: GalleryLayout ) => boolean
) => ( {
	type: 'block',
	blocks: [ 'core/gallery' ],
	variationName,
	// Hides the active variation from the block switcher's Transform list.
	isMatch: ( { layout }: GalleryAttributes ) => ! isActive( layout ),
	transform: ( attributes: GalleryAttributes, innerBlocks: Block[] ) => {
		const { columnCount, minimumColumnWidth } = attributes.layout ?? {};

		return createBlock(
			'core/gallery',
			{
				...attributes,
				layout: {
					type,
					...( Number.isInteger( columnCount ) &&
						( columnCount as number ) > 0 && { columnCount } ),
					...( typeof minimumColumnWidth === 'string' && {
						minimumColumnWidth,
					} ),
				},
			},
			innerBlocks
		);
	},
} );

const transforms = {
	from: [
		{
			type: 'block',
			isMultiBlock: true,
			blocks: [ 'core/image' ],
			transform: (
				attributes: Array< {
					align?: string;
					sizeSlug?: string;
					url?: string;
					width?: number;
					height?: number;
				} >
			) => {
				// Init the align and size from the first item which may be either the placeholder or an image.
				let { align, sizeSlug } = attributes[ 0 ];
				// Loop through all the images and check if they have the same align and size.
				align = attributes.every(
					( attribute ) => attribute.align === align
				)
					? align
					: undefined;
				sizeSlug = attributes.every(
					( attribute ) => attribute.sizeSlug === sizeSlug
				)
					? sizeSlug
					: undefined;

				const validImages = attributes.filter( ( { url } ) => url );

				const innerBlocks = validImages.map( ( image ) => {
					// Gallery images can't currently be resized so make sure height and width are undefined.
					image.width = undefined;
					image.height = undefined;
					return createBlock( 'core/image', image );
				} );

				return createBlock(
					'core/gallery',
					{
						align,
						sizeSlug,
					},
					innerBlocks
				);
			},
		},
		{
			type: 'shortcode',
			tag: 'gallery',
			transform( {
				named: { ids, columns = '3', link, orderby, size },
			}: {
				named: Record< string, string | undefined >;
			} ) {
				const imageIds = parseShortcodeIds( ids ).map( ( id ) =>
					parseInt( String( id ), 10 )
				);

				let linkTo = LINK_DESTINATION_NONE;
				if ( link === 'post' ) {
					linkTo = LINK_DESTINATION_ATTACHMENT;
				} else if ( link === 'file' ) {
					linkTo = LINK_DESTINATION_MEDIA;
				}

				const galleryBlock = createBlock(
					'core/gallery',
					{
						columns: parseInt( columns, 10 ),
						linkTo,
						randomOrder: orderby === 'rand',
						...( size && { sizeSlug: size } ),
					},
					imageIds.map( ( imageId ) =>
						createBlock( 'core/image', {
							id: imageId,
							...( size && { sizeSlug: size } ),
						} )
					)
				);

				return galleryBlock;
			},
			isMatch( {
				named,
			}: {
				named: Record< string, string | undefined >;
			} ) {
				return undefined !== named.ids;
			},
		},
		{
			// When created by drag and dropping multiple files on an insertion point. Because multiple
			// files must not be transformed to a gallery when dropped within a gallery there is another transform
			// within the image block to handle that case. Therefore this transform has to have priority 1
			// set so that it overrides the image block transformation when multiple images are dropped outside
			// of a gallery block.
			type: 'files',
			priority: 1,
			isMatch( files: File[] ) {
				return (
					files.length !== 1 &&
					files.every(
						( file ) => file.type.indexOf( 'image/' ) === 0
					)
				);
			},
			transform( files: File[] ) {
				const innerBlocks = files.map( ( file ) =>
					createBlock( 'core/image', {
						blob: createBlobURL( file ),
					} )
				);

				return createBlock( 'core/gallery', {}, innerBlocks );
			},
		},
		layoutVariationTransform(
			'gallery-grid',
			'grid',
			( layout ) => layout?.type === 'grid'
		),
		layoutVariationTransform( 'gallery-flex', 'flex', isGalleryFlexLayout ),
	],
	to: [
		{
			type: 'block',
			blocks: [ 'core/image' ],
			// A dynamic gallery has no inner blocks — its images are resolved
			// from a source at render time — so this transform would produce a
			// single empty image and drop the source. A gallery of videos only
			// has no image to transform into.
			isMatch: (
				{ dynamicContent }: GalleryAttributes,
				block?: { innerBlocks?: Block[] }
			) =>
				! dynamicContent &&
				( ! block?.innerBlocks?.length ||
					block.innerBlocks.some( isImageBlock ) ),
			transform: (
				{ align }: GalleryAttributes,
				innerBlocks: Block< GalleryImageBlockAttributes >[]
			) => {
				if ( innerBlocks.length > 0 ) {
					return innerBlocks.map( ( block ) => {
						// A video stays a Video block.
						if ( ! isImageBlock( block ) ) {
							return cloneBlock( block, { align } );
						}
						const {
							url,
							alt,
							caption,
							title,
							href,
							rel,
							linkClass,
							id,
							sizeSlug: imageSizeSlug,
							linkDestination,
							linkTarget,
							anchor,
							className,
						} = block.attributes;
						return createBlock( 'core/image', {
							align,
							url,
							alt,
							caption,
							title,
							href,
							rel,
							linkClass,
							id,
							sizeSlug: imageSizeSlug,
							linkDestination,
							linkTarget,
							anchor,
							className,
						} );
					} );
				}
				return createBlock( 'core/image', { align } );
			},
		},
		{
			type: 'block',
			blocks: [ 'core/group' ],
			variationName: 'group-grid',
			// As above: with no inner blocks to clone, a dynamic gallery would
			// transform into an empty grid.
			isMatch: ( { dynamicContent }: GalleryAttributes ) =>
				! dynamicContent,
			transform: (
				attributes: GalleryAttributes,
				innerBlocks: Block[]
			) => {
				const {
					allowResize,
					aspectRatio,
					caption,
					columns,
					dynamicContent,
					fixedHeight,
					ids,
					imageCrop,
					images,
					linkTarget,
					linkTo,
					navigationButtonType,
					randomOrder,
					shortCodeTransforms,
					sizeSlug,
					...rest
				} = attributes;
				return createBlock(
					'core/group',
					{
						...rest,
						layout: {
							type: 'grid',
							columnCount:
								columns ??
								defaultColumnsNumber( innerBlocks.length ),
						},
					},
					cloneInnerBlocks( innerBlocks )
				);
			},
		},
	],
};

export default transforms as BlockConfiguration< GalleryAttributes >[ 'transforms' ];
