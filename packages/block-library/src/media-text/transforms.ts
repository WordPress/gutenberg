import { createBlock } from '@wordpress/blocks';
import type { Block, BlockConfiguration } from '@wordpress/blocks';
import type { MediaTextAttributes } from './types';

const transforms = {
	from: [
		{
			type: 'block',
			blocks: [ 'core/image' ],
			transform: ( {
				alt,
				url,
				id,
				anchor,
				href,
				linkTarget,
				rel,
				linkClass,
				linkDestination,
			}: {
				alt?: string;
				url?: string;
				id?: number;
				anchor?: string;
				href?: string;
				linkTarget?: string;
				rel?: string;
				linkClass?: string;
				linkDestination?: string;
			} ) =>
				createBlock( 'core/media-text', {
					mediaAlt: alt,
					mediaId: id,
					mediaUrl: url,
					mediaType: 'image',
					anchor,
					href,
					linkTarget,
					rel,
					linkClass,
					linkDestination,
				} ),
		},
		{
			type: 'block',
			blocks: [ 'core/video' ],
			transform: ( {
				src,
				id,
				anchor,
			}: {
				src?: string;
				id?: number;
				anchor?: string;
			} ) =>
				createBlock( 'core/media-text', {
					mediaId: id,
					mediaUrl: src,
					mediaType: 'video',
					anchor,
				} ),
		},
		{
			type: 'block',
			blocks: [ 'core/cover' ],
			transform: (
				{
					align,
					alt,
					anchor,
					backgroundType,
					customGradient,
					customOverlayColor,
					gradient,
					id,
					overlayColor,
					style,
					textColor,
					url,
					useFeaturedImage,
				}: {
					align?: string;
					alt?: string;
					anchor?: string;
					backgroundType?: string;
					customGradient?: string;
					customOverlayColor?: string;
					gradient?: string;
					id?: number;
					overlayColor?: string;
					style?: {
						color?: {
							text?: string;
						};
					};
					textColor?: string;
					url?: string;
					useFeaturedImage?: boolean;
				},
				innerBlocks: Block[]
			) => {
				let additionalAttributes: Partial< MediaTextAttributes > = {};

				if ( customGradient ) {
					additionalAttributes = {
						style: {
							color: {
								gradient: customGradient,
							},
						},
					};
				} else if ( customOverlayColor ) {
					additionalAttributes = {
						style: {
							color: {
								background: customOverlayColor,
							},
						},
					};
				}

				// Maintain custom text color block support value.
				if ( style?.color?.text ) {
					additionalAttributes.style = {
						color: {
							...additionalAttributes.style?.color,
							text: style.color.text,
						},
					};
				}

				return createBlock(
					'core/media-text',
					{
						align,
						anchor,
						backgroundColor: overlayColor,
						gradient,
						mediaAlt: alt,
						mediaId: id,
						mediaType: backgroundType,
						mediaUrl: url,
						textColor,
						useFeaturedImage,
						...additionalAttributes,
					},
					innerBlocks
				);
			},
		},
	],
	to: [
		{
			type: 'block',
			blocks: [ 'core/image' ],
			isMatch: ( { mediaType, mediaUrl }: MediaTextAttributes ) => {
				return ! mediaUrl || mediaType === 'image';
			},
			transform: ( {
				mediaAlt,
				mediaId,
				mediaUrl,
				anchor,
				href,
				linkTarget,
				rel,
				linkClass,
				linkDestination,
			}: MediaTextAttributes ) => {
				return createBlock( 'core/image', {
					alt: mediaAlt,
					id: mediaId,
					url: mediaUrl,
					anchor,
					href,
					linkTarget,
					rel,
					linkClass,
					linkDestination,
				} );
			},
		},
		{
			type: 'block',
			blocks: [ 'core/video' ],
			isMatch: ( { mediaType, mediaUrl }: MediaTextAttributes ) => {
				return ! mediaUrl || mediaType === 'video';
			},
			transform: ( {
				mediaId,
				mediaUrl,
				anchor,
			}: MediaTextAttributes ) => {
				return createBlock( 'core/video', {
					id: mediaId,
					src: mediaUrl,
					anchor,
				} );
			},
		},
		{
			type: 'block',
			blocks: [ 'core/cover' ],
			transform: (
				{
					align,
					anchor,
					backgroundColor,
					focalPoint,
					gradient,
					mediaAlt,
					mediaId,
					mediaType,
					mediaUrl,
					style,
					textColor,
					useFeaturedImage,
				}: MediaTextAttributes,
				innerBlocks: Block[]
			) => {
				const additionalAttributes: Record< string, unknown > = {};

				// Migrate the background styles or gradient to Cover's custom
				// gradient and overlay properties.
				if ( style?.color?.gradient ) {
					additionalAttributes.customGradient = style.color.gradient;
				} else if ( style?.color?.background ) {
					additionalAttributes.customOverlayColor =
						style.color.background;
				}

				// Maintain custom text color support style.
				if ( style?.color?.text ) {
					additionalAttributes.style = {
						color: { text: style.color.text },
					};
				}

				const coverAttributes = {
					align,
					alt: mediaAlt,
					anchor,
					backgroundType: mediaType,
					dimRatio: !! mediaUrl || useFeaturedImage ? 50 : 100,
					focalPoint,
					gradient,
					id: mediaId,
					overlayColor: backgroundColor,
					textColor,
					url: mediaUrl,
					useFeaturedImage,
					...additionalAttributes,
				};

				return createBlock(
					'core/cover',
					coverAttributes,
					innerBlocks
				);
			},
		},
	],
};

export default transforms as BlockConfiguration< MediaTextAttributes >[ 'transforms' ];
