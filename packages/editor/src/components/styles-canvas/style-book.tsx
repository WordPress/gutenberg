import { useCallback, useMemo, forwardRef } from '@wordpress/element';
import type { ForwardedRef } from 'react';
import { useDispatch } from '@wordpress/data';
import { useGlobalStylesRevisions } from '@wordpress/global-styles-ui';
import type { GlobalStylesConfig } from '@wordpress/global-styles-engine';
import { store as interfaceStore } from '@wordpress/interface';
import StyleBook from '../style-book';
import { STYLE_BOOK_COLOR_GROUPS } from '../style-book/constants';
import type { StyleBookNoteActions } from '../style-book/types';
import { STYLE_BOOK_NOTES_SIDEBAR } from '../collab-sidebar/constants';
import { useStyleBookNotesContext } from '../style-book/notes/context';
import { useStyleBookNoteThreads } from '../style-book/notes/use-style-book-note-threads';
import { useStyleBookNotesEnabled } from '../style-book/notes/use-style-book-notes-enabled';
import { useGlobalStyles } from '../global-styles/hooks';

/**
 * Builds the notes affordances the Style Book renders beside each example.
 *
 * Returns nothing when notes are unavailable - no global styles record, or
 * a user or WordPress version that cannot store them - and the Style Book then
 * renders exactly as it did before notes existed.
 *
 * @param options
 * @param options.enabled Whether to fetch notes at all.
 * @return `noteActions` and the anchor to highlight.
 */
function useStyleBookNoteActions( {
	enabled = true,
}: { enabled?: boolean } = {} ): {
	noteActions?: StyleBookNoteActions;
	highlightedAnchor?: string | null;
	highlightRequest?: number;
} {
	const {
		setPendingAnchor,
		activeAnchor,
		activeAnchorRequest,
		setActiveAnchor,
	} = useStyleBookNotesContext();
	const { enableComplementaryArea } = useDispatch( interfaceStore );
	const { isEnabled } = useStyleBookNotesEnabled( { enabled } );

	/*
	 * The badges need anchors and counts, not titles, so this deliberately
	 * skips building the label map: `getExamples()` walks every registered
	 * block type, and the sidebar already pays that cost once. Both hooks
	 * issue the same comment query, which core-data resolves once.
	 */
	const { counts } = useStyleBookNoteThreads( { enabled: isEnabled } );

	const openNotes = useCallback(
		( anchor: string ) => {
			enableComplementaryArea( 'core', STYLE_BOOK_NOTES_SIDEBAR );
			setActiveAnchor( anchor );
		},
		[ enableComplementaryArea, setActiveAnchor ]
	);

	/*
	 * The examples are rendered by a memoized component, so these have to hold
	 * their identity: a new object here re-renders every block preview in the
	 * Style Book each time the canvas renders.
	 */
	const noteActions = useMemo< StyleBookNoteActions >(
		() => ( {
			counts,
			onAddNote: ( anchor ) => {
				setPendingAnchor( anchor );
				openNotes( anchor );
			},
			/*
			 * Reviewing existing notes is not the start of a new one, so a form
			 * left armed for another example is dropped rather than carried
			 * into a sidebar that is now showing something else.
			 */
			onOpenNotes: ( anchor ) => {
				setPendingAnchor( null );
				openNotes( anchor );
			},
		} ),
		[ counts, openNotes, setPendingAnchor ]
	);

	if ( ! isEnabled ) {
		return {};
	}

	return {
		highlightedAnchor: activeAnchor,
		highlightRequest: activeAnchorRequest,
		noteActions,
	};
}

function StyleBookWithNavigation( {
	path,
	onPathChange,
	userConfig,
	forwardedRef,
	noteActions,
	highlightedAnchor,
	highlightRequest,
}: {
	path?: string;
	onPathChange?: ( path: string ) => void;
	userConfig?: GlobalStylesConfig;
	forwardedRef?: ForwardedRef< HTMLDivElement >;
	noteActions?: StyleBookNoteActions;
	highlightedAnchor?: string | null;
	highlightRequest?: number;
} ) {
	return (
		<StyleBook
			ref={ forwardedRef }
			path={ path }
			userConfig={ userConfig }
			noteActions={ noteActions }
			highlightedAnchor={ highlightedAnchor }
			highlightRequest={ highlightRequest }
			isSelected={ ( blockName ) =>
				// Match '/blocks/core%2Fbutton' and
				// '/blocks/core%2Fbutton/typography', but not
				// '/blocks/core%2Fbuttons'.
				( path === `/blocks/${ encodeURIComponent( blockName ) }` ||
					path?.startsWith(
						`/blocks/${ encodeURIComponent( blockName ) }/`
					) ) as boolean
			}
			onSelect={ ( blockName ) => {
				if (
					STYLE_BOOK_COLOR_GROUPS.find(
						( group ) => group.slug === blockName
					)
				) {
					// Go to color palettes Global Styles.
					onPathChange?.( '/colors/palette' );
					return;
				}
				if ( blockName === 'typography' ) {
					// Go to typography Global Styles.
					onPathChange?.( '/typography' );
					return;
				}

				// Now go to the selected block.
				onPathChange?.( '/blocks/' + encodeURIComponent( blockName ) );
			} }
		/>
	);
}

function StylesCanvasRevisionStyleBook( {
	path,
	onPathChange,
	forwardedRef,
}: {
	path?: string;
	onPathChange?: ( path: string ) => void;
	forwardedRef?: ForwardedRef< HTMLDivElement >;
} ) {
	const { user: userConfig } = useGlobalStyles();
	const { revisions, isLoading } = useGlobalStylesRevisions();

	const revisionId = useMemo( () => {
		const match = path?.match( /^\/revisions\/(.+)$/ );
		return match ? match[ 1 ] : null;
	}, [ path ] );

	const selectedRevision = useMemo( () => {
		if ( ! revisionId || ! revisions.length ) {
			return null;
		}
		return revisions.find(
			( revision ) => String( revision.id ) === String( revisionId )
		);
	}, [ revisionId, revisions ] );

	if ( isLoading ) {
		return null;
	}

	return (
		<StyleBookWithNavigation
			forwardedRef={ forwardedRef }
			path={ path }
			onPathChange={ onPathChange }
			userConfig={ selectedRevision || userConfig }
		/>
	);
}

/**
 * Style Book content component for global styles.
 * Provides the business logic for StyleBook behavior in the global styles context.
 *
 * @param props              Component props.
 * @param props.path         Current path in global styles.
 * @param props.onPathChange Callback when the path changes.
 * @param ref                Ref to the Style Book component.
 * @return The Style Book component.
 */
function StylesCanvasStyleBook(
	{
		path,
		onPathChange,
	}: {
		path?: string;
		onPathChange?: ( path: string ) => void;
	},
	ref: ForwardedRef< HTMLDivElement >
) {
	// Revisions preview an older set of styles, so notes - which belong to the
	// current one - are left off there, matching the notes sidebar.
	const { noteActions, highlightedAnchor, highlightRequest } =
		useStyleBookNoteActions( {
			enabled: ! path?.startsWith( '/revisions' ),
		} );

	if ( path?.startsWith( '/revisions' ) ) {
		return (
			<StylesCanvasRevisionStyleBook
				forwardedRef={ ref }
				path={ path }
				onPathChange={ onPathChange }
			/>
		);
	}

	return (
		<StyleBookWithNavigation
			forwardedRef={ ref }
			path={ path }
			onPathChange={ onPathChange }
			noteActions={ noteActions }
			highlightedAnchor={ highlightedAnchor }
			highlightRequest={ highlightRequest }
		/>
	);
}

export default forwardRef( StylesCanvasStyleBook );
