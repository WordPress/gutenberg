import { useSelect, useDispatch } from '@wordpress/data';
import { useMemo } from '@wordpress/element';
import { store as preferencesStore } from '@wordpress/preferences';
import { useNavigate } from '@wordpress/route';
import { store as bootStore } from '../../store';
import type { DocumentHistory, DocumentReference } from '../../store/types';
import { unlock } from '../../lock-unlock';
import { getMenuTrigger } from '../site-rail/admin-bar';
import { getViewItemId } from '../site-rail/constants';
import {
	STYLES_SECTION_ID,
	useCanEditGlobalStyles,
} from '../site-rail/use-sections';

/**
 * Where the choice to keep the site editor's navigation on screen is kept,
 * among the site editor's preferences.
 */
const PREFERENCES_SCOPE = 'core/edit-site';
const PINNED_PREFERENCE = 'showSiteNavigation';

/**
 * The site editor's navigation: its sections, and which of them is open in
 * the panel beside the editor. It is on screen as a rail, and is also
 * reached from the menu in the admin bar, where the rail can be hidden. A
 * hidden rail still shows while a section is open.
 *
 * Whether the rail was hidden is remembered between visits. Nothing else
 * about it is.
 *
 * @return The rail, or `undefined` when the page registers no views.
 */
export function useRail() {
	const { views, openViewId, recentDocuments, isDistractionFree, isPinned } =
		useSelect( ( select ) => {
			const { getOpenViewId, getDocumentHistory } = unlock(
				select( bootStore )
			);
			return {
				views: select( bootStore ).getViews(),
				openViewId: getOpenViewId() as string | null,
				recentDocuments: ( getDocumentHistory() as DocumentHistory )
					.documents,
				isDistractionFree: !! select( preferencesStore ).get(
					'core',
					'distractionFree'
				),
				// The navigation is on screen unless it was hidden: the
				// preference is only `false` once that was chosen.
				isPinned:
					select( preferencesStore ).get(
						PREFERENCES_SCOPE,
						PINNED_PREFERENCE
					) !== false,
			};
		}, [] );
	// Links are registered once, before the page renders.
	const { getEntityLink } = useSelect( bootStore );
	const navigate = useNavigate();
	const { setOpenView } = unlock( useDispatch( bootStore ) );
	const { set: setPreference } = useDispatch( preferencesStore );
	const canEditGlobalStyles = useCanEditGlobalStyles();

	return useMemo( () => {
		if ( ! views.length ) {
			return undefined;
		}
		// Distraction-free mode hides the admin bar, and with it the rail
		// and the section it had open. Styles opens with the page, before it
		// is known whether the site has any: it closes if it has none.
		const isUnavailable =
			openViewId === STYLES_SECTION_ID && canEditGlobalStyles === false;
		const shownViewId =
			isDistractionFree || isUnavailable ? null : openViewId;
		return {
			views,
			/**
			 * Whether the navigation is kept on screen, as a rail.
			 */
			isPinned,
			onTogglePinned: () =>
				setPreference(
					PREFERENCES_SCOPE,
					PINNED_PREFERENCE,
					! isPinned
				),
			/**
			 * Whether the rail is on screen: it is kept there, and this
			 * isn't distraction-free mode.
			 */
			isShown: isPinned && ! isDistractionFree,
			openViewId: shownViewId,
			onChangeView: ( id: string | null ) => setOpenView( id ),
			// Closing a section from its panel, or from the editor's Edit
			// button, hands focus back to what opened it.
			onCloseView: () => {
				setOpenView( null );
				// A hidden rail goes away with the section, and its items too.
				const opener =
					( isPinned &&
						shownViewId &&
						document.getElementById(
							getViewItemId( shownViewId )
						) ) ||
					getMenuTrigger();
				opener?.focus();
			},
			// With Styles open the editor can preview all of the site's
			// documents, these first, and opens the one that is chosen. It
			// also opens what a link of a previewed page or post leads to.
			recentDocuments,
			onOpenDocument: ( { postType, id }: DocumentReference ) => {
				const to = getEntityLink( postType, id );
				if ( to ) {
					navigate( { to } );
				}
			},
			onOpenHomepage: () => navigate( { to: '/' } ),
		};
	}, [
		views,
		openViewId,
		recentDocuments,
		getEntityLink,
		navigate,
		isDistractionFree,
		isPinned,
		canEditGlobalStyles,
		setOpenView,
		setPreference,
	] );
}
