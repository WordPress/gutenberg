import clsx from 'clsx';
import { RichText, useBlockProps } from '@wordpress/block-editor';
import type { BlockSaveProps } from '@wordpress/blocks';
import { isRTL } from '@wordpress/i18n';
import type { ParagraphAttributes } from './types';
import { getDropCapOptions, getDropCapStyles } from './drop-cap';

export default function save( {
	attributes,
}: BlockSaveProps< ParagraphAttributes > ) {
	const { content, dropCap, direction, style } = attributes;
	const textAlign = style?.typography?.textAlign;
	const hasDropCap =
		dropCap &&
		textAlign !== ( isRTL() ? 'left' : 'right' ) &&
		textAlign !== 'center';
	const { preset } = getDropCapOptions( attributes.dropCapOptions );
	const className = clsx( {
		'has-drop-cap': hasDropCap,
		[ `has-drop-cap-${ preset }` ]: hasDropCap && preset,
	} );

	return (
		<p
			{ ...useBlockProps.save( {
				className,
				dir: direction,
				style: hasDropCap ? getDropCapStyles( attributes ) : undefined,
			} ) }
		>
			<RichText.Content value={ content } />
		</p>
	);
}
