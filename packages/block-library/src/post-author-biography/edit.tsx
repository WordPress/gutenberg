import { useBlockProps } from '@wordpress/block-editor';
import type { BlockEditProps } from '@wordpress/blocks';
import { useSelect } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { store as coreStore } from '@wordpress/core-data';
import type { Post } from '@wordpress/core-data';
import useDeprecatedTextAlign from '../utils/deprecated-text-align-attributes';
import type { StyledBlockAttributes } from '../utils/types';
import type { PostAuthorBiographyBlockContext } from './types';

function PostAuthorBiographyEdit(
	props: BlockEditProps< StyledBlockAttributes > & {
		context: PostAuthorBiographyBlockContext;
	}
) {
	useDeprecatedTextAlign( props );
	const {
		context: { postType, postId },
	} = props;
	const { authorDetails } = useSelect(
		( select ) => {
			const { getEditedEntityRecord, getUser } = select( coreStore );
			const _authorId = (
				getEditedEntityRecord(
					'postType',
					postType!,
					postId!
				) as unknown as Post | undefined
			 )?.author;

			return {
				authorDetails: _authorId ? getUser( _authorId ) : null,
			};
		},
		[ postType, postId ]
	);

	const blockProps = useBlockProps();

	const displayAuthorBiography =
		authorDetails?.description || __( 'Author Biography' );

	return (
		<>
			<div
				{ ...blockProps }
				dangerouslySetInnerHTML={ { __html: displayAuthorBiography } }
			/>
		</>
	);
}

export default PostAuthorBiographyEdit;
