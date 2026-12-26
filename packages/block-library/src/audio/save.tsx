import clsx from 'clsx';
import {
	RichText,
	useBlockProps,
	__experimentalGetElementClassName,
} from '@wordpress/block-editor';
import type { BlockSaveProps } from '@wordpress/blocks';
import type { AudioAttributes } from './types';

export default function save( {
	attributes,
}: BlockSaveProps< AudioAttributes > ) {
	const { autoplay, caption, cover, coverAspectRatio, loop, preload, src } =
		attributes;

	return (
		src && (
			<figure
				{ ...useBlockProps.save( {
					className: clsx( { 'has-cover': !! cover } ),
				} ) }
			>
				{ cover && (
					<img
						className="wp-block-audio__cover"
						src={ cover }
						alt=""
						style={
							coverAspectRatio
								? { aspectRatio: coverAspectRatio }
								: undefined
						}
					/>
				) }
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
						className={ __experimentalGetElementClassName(
							'caption'
						) }
					/>
				) }
			</figure>
		)
	);
}
