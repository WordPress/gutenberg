import { createBlobURL, isBlobURL } from '@wordpress/blob';
import { createBlock, getBlockAttributes } from '@wordpress/blocks';
import type { BlockConfiguration } from '@wordpress/blocks';
import type { VideoAttributes } from './types';

const schema = ( {
	phrasingContentSchema,
}: {
	phrasingContentSchema: Record< string, unknown >;
} ) => ( {
	figure: {
		require: [ 'video' ],
		children: {
			video: {
				attributes: [
					'src',
					'poster',
					'controls',
					'autoplay',
					'loop',
					'muted',
					'preload',
					'playsinline',
				],
			},
			figcaption: {
				children: phrasingContentSchema,
			},
		},
	},
} );

const transforms: BlockConfiguration< VideoAttributes >[ 'transforms' ] = {
	from: [
		{
			type: 'files',
			isMatch( files ) {
				return (
					files.length === 1 &&
					files[ 0 ].type.indexOf( 'video/' ) === 0
				);
			},
			transform( files ) {
				const file = files[ 0 ];
				// We don't need to upload the media directly here
				// It's already done as part of the `componentDidMount`
				// in the video block
				const block = createBlock( 'core/video', {
					blob: createBlobURL( file ),
				} );
				return block;
			},
		},
		{
			type: 'shortcode',
			tag: 'video',
			attributes: {
				src: {
					type: 'string',
					shortcode: ( {
						named: { src, mp4, m4v, webm, ogv, flv },
					} ) => {
						return src || mp4 || m4v || webm || ogv || flv;
					},
				},
				poster: {
					type: 'string',
					shortcode: ( { named: { poster } } ) => {
						return poster;
					},
				},
				loop: {
					type: 'string',
					shortcode: ( { named: { loop } } ) => {
						return loop;
					},
				},
				autoplay: {
					type: 'string',
					shortcode: ( { named: { autoplay } } ) => {
						return autoplay;
					},
				},
				preload: {
					type: 'string',
					shortcode: ( { named: { preload } } ) => {
						return preload;
					},
				},
			},
		},
		{
			// A figure keeps its caption, which the bare video below has none of.
			type: 'raw',
			isMatch: ( node ) =>
				node.nodeName === 'FIGURE' &&
				!! ( node as HTMLElement ).querySelector( 'video' ),
			schema,
			transform: ( node ) =>
				createBlock(
					'core/video',
					getBlockAttributes(
						'core/video',
						( node as HTMLElement ).outerHTML
					)
				),
		},
		{
			type: 'raw',
			isMatch: ( node ) =>
				node.nodeName === 'P' &&
				( node as HTMLElement ).children.length === 1 &&
				( node.firstChild as HTMLElement ).nodeName === 'VIDEO',
			transform: ( node ) => {
				const videoElement = node.firstChild as HTMLElement;
				const attributes: Partial< VideoAttributes > = {
					autoplay: videoElement.hasAttribute( 'autoplay' )
						? true
						: undefined,
					controls: videoElement.hasAttribute( 'controls' )
						? undefined
						: false,
					loop: videoElement.hasAttribute( 'loop' )
						? true
						: undefined,
					muted: videoElement.hasAttribute( 'muted' )
						? true
						: undefined,
					preload:
						videoElement.getAttribute( 'preload' ) || undefined,
					playsInline: videoElement.hasAttribute( 'playsinline' )
						? true
						: undefined,
					poster: videoElement.getAttribute( 'poster' ) || undefined,
					src: videoElement.getAttribute( 'src' ) || undefined,
				};
				if ( isBlobURL( attributes.src ) ) {
					attributes.blob = attributes.src;
					delete attributes.src;
				}
				return createBlock( 'core/video', attributes );
			},
		},
	],
};

export default transforms;
