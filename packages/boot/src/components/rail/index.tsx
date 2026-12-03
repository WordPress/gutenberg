import { useSelect, useDispatch } from '@wordpress/data';
import { useMemo } from '@wordpress/element';
import { store as preferencesStore } from '@wordpress/preferences';
import { store as bootStore } from '../../store';

const PREFERENCE_SCOPE = 'core/boot';
const PREFERENCE_KEY = 'railView';

/**
 * The views registered for the editor's rail, and which of them is open, in
 * the shape the editor takes them.
 *
 * The open view is remembered per person. Until one has been chosen, the
 * first view is open; closing it is remembered as `null`.
 *
 * @return The rail, or `undefined` when the page registers no views.
 */
export function useRail() {
	const { views, openViewId } = useSelect( ( select ) => {
		const allViews = select( bootStore ).getViews();
		const stored = select( preferencesStore ).get(
			PREFERENCE_SCOPE,
			PREFERENCE_KEY
		) as string | null | undefined;
		return {
			views: allViews,
			openViewId:
				stored === undefined ? ( allViews[ 0 ]?.id ?? null ) : stored,
		};
	}, [] );
	const { set } = useDispatch( preferencesStore );

	return useMemo(
		() =>
			views.length
				? {
						views,
						openViewId,
						onChangeView: ( id: string | null ) =>
							set( PREFERENCE_SCOPE, PREFERENCE_KEY, id ),
					}
				: undefined,
		[ views, openViewId, set ]
	);
}
