import { createBlobURL } from '@wordpress/blob';
import { createBlock } from '@wordpress/blocks';
import type { BlockConfiguration } from '@wordpress/blocks';
import getMediaShortcodeBoolean from '../utils/get-media-shortcode-boolean';
import type { AudioAttributes } from './types';

const transforms: BlockConfiguration< AudioAttributes >[ 'transforms' ] = {
	from: [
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
					type: 'boolean',
					shortcode: ( { named: { loop } } ) =>
						getMediaShortcodeBoolean( loop ),
				},
				autoplay: {
					type: 'boolean',
					shortcode: ( { named: { autoplay } } ) =>
						getMediaShortcodeBoolean( autoplay ),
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
