import { RichText } from '@wordpress/block-editor';
import type { BlockDeprecation, BlockSaveProps } from '@wordpress/blocks';
import type { AudioAttributes } from './types';

const deprecated: BlockDeprecation< AudioAttributes >[] = [
	{
		attributes: {
			src: {
				type: 'string',
				source: 'attribute',
				selector: 'audio',
				attribute: 'src',
			},
			caption: {
				type: 'string',
				source: 'html',
				selector: 'figcaption',
			},
			id: {
				type: 'number',
			},
			autoplay: {
				type: 'boolean',
				source: 'attribute',
				selector: 'audio',
				attribute: 'autoplay',
			},
			loop: {
				type: 'boolean',
				source: 'attribute',
				selector: 'audio',
				attribute: 'loop',
			},
			preload: {
				type: 'string',
				source: 'attribute',
				selector: 'audio',
				attribute: 'preload',
			},
		},
		supports: {
			align: true,
		},
		save( { attributes }: BlockSaveProps< AudioAttributes > ) {
			const { autoplay, caption, loop, preload, src } = attributes;

			return (
				<figure>
					<audio
						// @ts-expect-error `controls` is typed boolean, but trunk passes `"controls"`.
						controls="controls"
						src={ src }
						autoPlay={ autoplay }
						loop={ loop }
						preload={ preload }
					/>
					{ ! RichText.isEmpty( caption ) && (
						<RichText.Content
							tagName="figcaption"
							value={ caption }
						/>
					) }
				</figure>
			);
		},
	},
];

export default deprecated;
