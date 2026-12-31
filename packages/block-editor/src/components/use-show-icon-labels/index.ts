import { useSelect } from '@wordpress/data';
import { store as preferencesStore } from '@wordpress/preferences';

/**
 * Returns whether the "Show button text labels" preference is on. Toolbar
 * buttons then show their label as text, so they don't need a tooltip that
 * repeats it.
 *
 * @return Whether button text labels are shown.
 */
export function useShowIconLabels(): boolean {
	return useSelect(
		( select ) =>
			!! select( preferencesStore ).get( 'core', 'showIconLabels' ),
		[]
	);
}
