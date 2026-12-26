import { createBlobURL } from '@wordpress/blob';
import { createBlock, getBlockAttributes } from '@wordpress/blocks';
import type { BlockConfiguration } from '@wordpress/blocks';
import type { AudioAttributes } from './types';

const schema = ( {
	phrasingContentSchema,
}: {
	phrasingContentSchema: Record< string, unknown >;
} ) => ( {
	figure: {
		require: [ 'audio' ],
		children: {
			audio: {
				attributes: [
					'src',
					'controls',
					'autoplay',
					'loop',
					'preload',
				],
			},
			figcaption: {
				children: phrasingContentSchema,
			},
		},
	},
} );

const transforms: BlockConfiguration< AudioAttributes >[ 'transforms' ] = {
	from: [
		{
			type: 'raw',
			isMatch: ( node ) =>
				node.nodeName === 'FIGURE' &&
				!! ( node as HTMLElement ).querySelector( 'audio' ),
			schema,
			transform: ( node ) =>
				createBlock(
					'core/audio',
					getBlockAttributes(
						'core/audio',
						( node as HTMLElement ).outerHTML
					)
				),
		},
		{
			type: 'files',
			isMatch( files ) {
				return (
					files.length === 1 &&
					files[ 0 ].type.indexOf( 'audio/' ) === 0
				);
			},
			transform( files ) {
				const file = files[ 0 ];
				// We don't need to upload the media directly here
				// It's already done as part of the `componentDidMount`
				// in the audio block.
				const block = createBlock( 'core/audio', {
					blob: createBlobURL( file ),
				} );

				return block;
			},
		},
		{
			type: 'shortcode',
			tag: 'audio',
			attributes: {
				src: {
					type: 'string',
					shortcode: ( {
						named: { src, mp3, m4a, ogg, wav, wma },
					} ) => {
						return src || mp3 || m4a || ogg || wav || wma;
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
	],
};

export default transforms;
