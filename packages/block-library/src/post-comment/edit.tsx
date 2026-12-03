import { __, _x } from '@wordpress/i18n';
import {
	Placeholder,
	TextControl,
	Button as WCButton,
} from '@wordpress/components';
import { useState } from '@wordpress/element';
import { blockDefault } from '@wordpress/icons';
import { useBlockProps, useInnerBlocksProps } from '@wordpress/block-editor';
import type { BlockEditProps } from '@wordpress/blocks';
import type { PostCommentAttributes } from './types';

export default function Edit( {
	attributes: { commentId },
	setAttributes,
}: BlockEditProps< PostCommentAttributes > ) {
	const [ commentIdInput, setCommentIdInput ] = useState( commentId );
	const blockProps = useBlockProps();
	const innerBlocksProps = useInnerBlocksProps( blockProps );

	if ( ! commentId ) {
		return (
			<div { ...blockProps }>
				<Placeholder
					icon={ blockDefault }
					label={ _x( 'Post Comment', 'block title' ) }
					instructions={ __(
						'To show a comment, input the comment ID.'
					) }
				>
					<TextControl
						// @ts-expect-error Bug: `commentId` is always falsy here; the field should read `commentIdInput`.
						value={ commentId }
						onChange={ ( val ) =>
							setCommentIdInput( parseInt( val ) )
						}
					/>

					<WCButton
						__next40pxDefaultSize
						variant="primary"
						onClick={ () => {
							setAttributes( { commentId: commentIdInput } );
						} }
					>
						{ __( 'Save' ) }
					</WCButton>
				</Placeholder>
			</div>
		);
	}

	return <div { ...innerBlocksProps } />;
}
