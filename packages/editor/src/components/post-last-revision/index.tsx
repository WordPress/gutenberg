import { sprintf, __ } from '@wordpress/i18n';
import { Button as WCButton } from '@wordpress/components';
import { useSelect, useDispatch } from '@wordpress/data';
import { backup } from '@wordpress/icons';
import { addQueryArgs } from '@wordpress/url';
import PostLastRevisionCheck from './check';
import { store as editorStore } from '../../store';
import { unlock } from '../../lock-unlock';

/**
 * Renders the component for displaying the last revision of a post.
 *
 * @return The rendered component.
 */
function PostLastRevision() {
	const { lastRevisionId, revisionsCount, disableVisualRevisions } =
		useSelect( ( select ) => {
			const {
				getCurrentPostLastRevisionId,
				getCurrentPostRevisionsCount,
				getEditorSettings,
			} = select( editorStore );
			return {
				lastRevisionId: getCurrentPostLastRevisionId(),
				revisionsCount: getCurrentPostRevisionsCount(),
				disableVisualRevisions:
					!! getEditorSettings().disableVisualRevisions,
			};
		}, [] );
	const { setCurrentRevisionId } = unlock( useDispatch( editorStore ) );

	const buttonProps = disableVisualRevisions
		? {
				href: addQueryArgs( 'revision.php', {
					revision: lastRevisionId,
				} ),
			}
		: { onClick: () => setCurrentRevisionId( lastRevisionId ) };

	return (
		<PostLastRevisionCheck>
			<WCButton
				__next40pxDefaultSize
				{ ...buttonProps }
				className="editor-post-last-revision__title"
				icon={ backup }
				iconPosition="right"
				text={ sprintf(
					/* translators: %s: number of revisions. */
					__( 'Revisions (%s)' ),
					String( revisionsCount )
				) }
			/>
		</PostLastRevisionCheck>
	);
}

export default PostLastRevision;
