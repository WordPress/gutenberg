import { useSelect, useDispatch } from '@wordpress/data';
import { useMemo } from '@wordpress/element';
import { store as preferencesStore } from '@wordpress/preferences';
import { store as bootStore } from '../../store';
import { unlock } from '../../lock-unlock';
import { getMenuTrigger } from '../site-rail/admin-bar';
import { getViewItemId } from '../site-rail/constants';
import {
	STYLES_SECTION_ID,
	useCanEditGlobalStyles,
} from '../site-rail/use-sections';

/**
 * The rail: the site editor's sections registered for it, and which of them
 * is open in the panel beside it.
 *
 * Nothing about it is remembered between visits.
 *
 * @return The rail, or `undefined` when the page registers no views.
 */
export function useRail() {
	const { views, openViewId, isDistractionFree } = useSelect( ( select ) => {
		const { getOpenViewId } = unlock( select( bootStore ) );
		return {
			views: select( bootStore ).getViews(),
			openViewId: getOpenViewId() as string | null,
			isDistractionFree: !! select( preferencesStore ).get(
				'core',
				'distractionFree'
			),
		};
	}, [] );
	const { setOpenView } = unlock( useDispatch( bootStore ) );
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
			 * Whether the rail is on screen. It always is, outside
			 * distraction-free mode.
			 */
			isShown: ! isDistractionFree,
			openViewId: shownViewId,
			onChangeView: ( id: string | null ) => setOpenView( id ),
			// Closing a section from its panel, or from the editor's Edit
			// button, hands focus back to what opened it.
			onCloseView: () => {
				setOpenView( null );
				const opener =
					( shownViewId &&
						document.getElementById(
							getViewItemId( shownViewId )
						) ) ||
					getMenuTrigger();
				opener?.focus();
			},
			// With a section open the editor only previews, and these move
			// through the documents that were previewed.
			onBack: () => window.history.back(),
			onForward: () => window.history.forward(),
		};
	}, [
		views,
		openViewId,
		isDistractionFree,
		canEditGlobalStyles,
		setOpenView,
	] );
}
