import { __, _x } from '@wordpress/i18n';
import { TextControl, Button as WCButton } from '@wordpress/components';
import { useState } from '@wordpress/element';
import { blockDefault } from '@wordpress/icons';
import {
	useBlockProps,
	useInnerBlocksProps,
	privateApis as blockEditorPrivateApis,
} from '@wordpress/block-editor';
import type { BlockEditProps } from '@wordpress/blocks';
import type { PostCommentAttributes } from './types';
import { unlock } from '../lock-unlock';

const { Placeholder } = unlock( blockEditorPrivateApis );

export default function Edit( {
	attributes: { commentId },
	setAttributes,
}: BlockEditProps< PostCommentAttributes > ) {
	const [ commentIdInput, setCommentIdInput ] = useState(
		commentId !== undefined ? String( commentId ) : ''
	);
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
						value={ commentIdInput }
						onChange={ setCommentIdInput }
					/>

					<WCButton
						__next40pxDefaultSize
						variant="primary"
						onClick={ () => {
							const parsed = parseInt( commentIdInput, 10 );
							setAttributes( {
								commentId: Number.isNaN( parsed )
									? undefined
									: parsed,
							} );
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
