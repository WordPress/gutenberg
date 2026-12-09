import { useSelect, useDispatch } from '@wordpress/data';
import { useMemo } from '@wordpress/element';
import { store as bootStore } from '../../store';
import { unlock } from '../../lock-unlock';
import { getViewItemId } from '../site-rail/constants';

/**
 * The rail: whether it is shown, the views registered for it, and which of
 * them is open in the panel beside it.
 *
 * Nothing about it is remembered between visits. The rail starts hidden, so
 * the canvas has the whole screen until the rail is asked for.
 *
 * @return The rail, or `undefined` when the page registers no views.
 */
export function useRail() {
	const { views, isOpen, openViewId } = useSelect( ( select ) => {
		const { isRailOpen, getOpenViewId } = unlock( select( bootStore ) );
		return {
			views: select( bootStore ).getViews(),
			isOpen: isRailOpen() as boolean,
			openViewId: getOpenViewId() as string | null,
		};
	}, [] );
	const { toggleRail, setIsRailOpen, setOpenView } = unlock(
		useDispatch( bootStore )
	);

	return useMemo(
		() =>
			views.length
				? {
						views,
						isOpen,
						openViewId,
						onToggle: () => toggleRail(),
						onClose: () => setIsRailOpen( false ),
						onChangeView: ( id: string | null ) =>
							setOpenView( id ),
						// Closing a view from its panel hands focus back to
						// the rail item that opened it.
						onCloseView: () => {
							setOpenView( null );
							if ( openViewId ) {
								document
									.getElementById(
										getViewItemId( openViewId )
									)
									?.focus();
							}
						},
					}
				: undefined,
		[ views, isOpen, openViewId, toggleRail, setIsRailOpen, setOpenView ]
	);
}
