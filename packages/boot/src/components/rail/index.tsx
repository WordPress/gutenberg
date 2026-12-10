import { useSelect, useDispatch } from '@wordpress/data';
import { useMemo } from '@wordpress/element';
import { store as preferencesStore } from '@wordpress/preferences';
import { store as bootStore } from '../../store';
import { unlock } from '../../lock-unlock';
import { getMenuTrigger } from '../site-rail/admin-bar';
import { getViewItemId } from '../site-rail/constants';

/**
 * The rail: the site editor's sections registered for it, whether it stays
 * on screen, and which section is open in the panel beside it.
 *
 * Nothing about it is remembered between visits.
 *
 * @return The rail, or `undefined` when the page registers no views.
 */
export function useRail() {
	const { views, isOpen, openViewId, isDistractionFree } = useSelect(
		( select ) => {
			const { isRailOpen, getOpenViewId } = unlock( select( bootStore ) );
			return {
				views: select( bootStore ).getViews(),
				isOpen: isRailOpen() as boolean,
				openViewId: getOpenViewId() as string | null,
				isDistractionFree: !! select( preferencesStore ).get(
					'core',
					'distractionFree'
				),
			};
		},
		[]
	);
	const { setIsRailOpen, setOpenView } = unlock( useDispatch( bootStore ) );

	return useMemo( () => {
		if ( ! views.length ) {
			return undefined;
		}
		// Distraction-free mode hides the admin bar, and with it the rail
		// and the section it had open.
		const shownViewId = isDistractionFree ? null : openViewId;
		return {
			views,
			/**
			 * Whether the rail is kept on screen, as chosen in the menu.
			 */
			isOpen,
			/**
			 * Whether the rail is on screen now.
			 */
			isShown: isOpen && ! isDistractionFree,
			openViewId: shownViewId,
			onSetIsOpen: ( value: boolean ) => setIsRailOpen( value ),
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
		isOpen,
		openViewId,
		isDistractionFree,
		setIsRailOpen,
		setOpenView,
	] );
}
