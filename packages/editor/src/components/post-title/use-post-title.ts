import { useDispatch, useSelect } from '@wordpress/data';
import { useCallback, useMemo } from '@wordpress/element';
import { useEntityProp } from '@wordpress/core-data';
import { store as editorStore } from '../../store';
import { EDITOR_INTENT_SUGGEST } from '../../store/constants';
import { unlock } from '../../lock-unlock';
import { diffRevisionHTML } from '../post-revisions-preview/block-diff';

/**
 * Custom hook for managing the post title in the editor.
 *
 * In the revisions preview, `useEntityProp` already returns the revision's
 * title. When changes are shown, it is returned with inline diff marks against
 * the previous revision, matching how the revision's blocks are marked. The
 * setter is a no-op there, so the title cannot be edited.
 *
 * In Suggest intent the setter never writes the post: the edit is held in the
 * editor store as a proposed title (saved as a note by the auto-saver), and
 * the proposed title is what the field shows.
 *
 * @return An object containing the current title, a function to update the title, and whether a title suggestion is pending.
 */
export default function usePostTitle() {
	const { postType, postId, previousTitle, isSuggesting, titleProposal } =
		useSelect( ( select ) => {
			const {
				getCurrentPostType,
				getCurrentPostId,
				isRevisionsMode,
				isShowingRevisionDiff,
				getComparedVersion,
				getEditorIntent,
				getPostFieldProposals,
			} = unlock( select( editorStore ) );
			const isDiffing = isRevisionsMode() && isShowingRevisionDiff();

			return {
				postType: getCurrentPostType(),
				postId: getCurrentPostId(),
				isSuggesting: getEditorIntent() === EDITOR_INTENT_SUGGEST,
				titleProposal: getPostFieldProposals().title,
				// The oldest revision has nothing to compare against, so its whole
				// title reads as added.
				previousTitle: isDiffing
					? ( getComparedVersion()?.title?.raw ?? '' )
					: undefined,
			};
		}, [] );

	const [ title, setEntityTitle ] = useEntityProp< string >(
		'postType',
		postType!,
		'title',
		postId!
	);

	// The title is not a block, so its proposal has no marker to live in; it
	// is held in the editor store with the other post field proposals.
	const { editPost } = useDispatch( editorStore );
	const proposedTitle =
		isSuggesting && titleProposal ? titleProposal.proposed : undefined;
	const isSuggestionPending =
		proposedTitle !== undefined && proposedTitle !== titleProposal.baseline;

	const setTitle = useCallback(
		( newTitle: string ) => {
			// `editPost` holds the title as a proposal while suggesting.
			if ( isSuggesting ) {
				editPost( { title: newTitle } );
				return;
			}
			setEntityTitle( newTitle );
		},
		[ isSuggesting, setEntityTitle, editPost ]
	);

	const shownTitle = proposedTitle ?? title;
	const value = useMemo(
		() =>
			previousTitle === undefined
				? shownTitle
				: diffRevisionHTML( shownTitle!, previousTitle ),
		[ shownTitle, previousTitle ]
	);

	return { title: value, setTitle, isSuggestionPending };
}
