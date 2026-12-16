import { useEffect } from '@wordpress/element';
import { useRegistry } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { store as noticesStore } from '@wordpress/notices';
import { useNavigate } from '@wordpress/route';
import { __, sprintf } from '@wordpress/i18n';
import { decodeEntities } from '@wordpress/html-entities';
import { store as bootStore } from '../../store';

const DRAFT_STATUSES = [ 'draft', 'auto-draft' ];

type EditedPost = {
	status?: string;
	title?: string | { raw?: string };
	content?: string | { raw?: string } | ( ( record: unknown ) => string );
};

/**
 * Returns the edited post's title and whether it has any content.
 *
 * @param record The edited post.
 * @return The title, and whether the post has a title or content.
 */
function describe( record: EditedPost ) {
	const rawTitle =
		typeof record.title === 'string'
			? record.title
			: ( record.title?.raw ?? '' );
	// What a new post is titled until it has a title of its own.
	const title =
		record.status === 'auto-draft' && rawTitle === 'Auto Draft'
			? ''
			: rawTitle;
	let content = '';
	if ( typeof record.content === 'function' ) {
		content = record.content( record );
	} else if ( typeof record.content === 'string' ) {
		content = record.content;
	} else {
		content = record.content?.raw ?? '';
	}
	return {
		title: title.trim(),
		// Not whether it has blocks: clicking into an empty canvas adds an
		// empty paragraph, which isn't content.
		hasContent: !! title.trim() || !! content.trim(),
	};
}

/**
 * Saves a draft when the editor moves on from it with unsaved changes, so
 * opening another document doesn't leave them behind. Drafts aren't public, so
 * saving them changes nothing anyone else sees. Published posts keep their
 * changes in the editor, for the Save button.
 *
 * A draft with no title and no content isn't saved, so a post created and
 * left at once doesn't linger as an empty draft.
 *
 * @param entity         The entity the editor shows, as `postType:postId`.
 * @param previousEntity The entity it showed before.
 */
export default function useSaveDraftOnLeave(
	entity: string | null,
	previousEntity: string | null | undefined
) {
	const registry = useRegistry();
	const navigate = useNavigate();

	useEffect( () => {
		if ( ! previousEntity || ! entity || previousEntity === entity ) {
			return;
		}

		const separator = previousEntity.indexOf( ':' );
		const postType = previousEntity.slice( 0, separator );
		const postId = previousEntity.slice( separator + 1 );

		const core = registry.select( coreStore );
		if ( ! core.hasEditsForEntityRecord( 'postType', postType, postId ) ) {
			return;
		}

		const saved = core.getEntityRecord( 'postType', postType, postId ) as
			{ status?: string } | undefined;
		const edited = core.getEditedEntityRecord(
			'postType',
			postType,
			postId
		) as EditedPost | undefined;

		// Only drafts that stay drafts: an edit that publishes the post is
		// left for the user to confirm.
		if (
			! saved?.status ||
			! DRAFT_STATUSES.includes( saved.status ) ||
			! edited?.status ||
			! DRAFT_STATUSES.includes( edited.status )
		) {
			return;
		}

		const { title, hasContent } = describe( edited );
		if ( ! hasContent ) {
			return;
		}

		const name = decodeEntities( title ) || __( '(no title)' );
		const notices = registry.dispatch( noticesStore );

		registry
			.dispatch( coreStore )
			.saveEditedEntityRecord( 'postType', postType, postId )
			.then( () => {
				const error = registry
					.select( coreStore )
					.getLastEntitySaveError( 'postType', postType, postId );
				if ( ! error ) {
					notices.createSuccessNotice(
						sprintf(
							/* translators: %s: The draft's title. */
							__( '“%s” saved as a draft.' ),
							name
						),
						{ type: 'snackbar', id: 'boot-draft-saved' }
					);
					return;
				}

				const link = registry
					.select( bootStore )
					.getEntityLink( postType, postId );
				notices.createErrorNotice(
					sprintf(
						/* translators: %s: The draft's title. */
						__(
							'Your changes to “%s” weren’t saved. Open it to try again.'
						),
						name
					),
					{
						type: 'snackbar',
						id: 'boot-draft-save-failed',
						explicitDismiss: true,
						actions: link
							? [
									{
										label: __( 'Open' ),
										onClick: () => navigate( { to: link } ),
									},
								]
							: [],
					}
				);
			} );
	}, [ entity, previousEntity, registry, navigate ] );
}
