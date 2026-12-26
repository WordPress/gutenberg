import { useSettings } from '@wordpress/block-editor';
import { privateApis as globalStylesEnginePrivateApis } from '@wordpress/global-styles-engine';
import { unlock } from '../../lock-unlock';
import type { NavigationLayoutConfig } from '../types';

const { getResponsiveMediaQueries } = unlock( globalStylesEnginePrivateApis );

/**
 * Returns a menu orientation, which is horizontal unless set to vertical.
 *
 * @param layout Layout configuration.
 * @return The orientation.
 */
function getOrientation( layout?: NavigationLayoutConfig ) {
	return layout?.orientation === 'vertical' ? 'vertical' : 'horizontal';
}

/**
 * Checks whether a Navigation block has the same orientation on every
 * viewport, as a viewport can override the orientation of the base layout.
 *
 * @param layout Base layout configuration.
 * @param style  Block style attribute.
 * @return Whether the menu has the same orientation on every viewport.
 */
export default function useHasFixedOrientation(
	layout?: NavigationLayoutConfig,
	style?: object
): boolean {
	const [ viewportSettings ] = useSettings( 'viewport' );
	const orientation = getOrientation( layout );

	const viewportStyles = style as
		Record< string, { layout?: unknown } | undefined > | undefined;
	return Object.keys( getResponsiveMediaQueries( viewportSettings ) ).every(
		( viewport ) => {
			const viewportLayout = viewportStyles?.[ viewport ]?.layout;
			return (
				! viewportLayout ||
				typeof viewportLayout !== 'object' ||
				! Object.hasOwn( viewportLayout, 'orientation' ) ||
				getOrientation( viewportLayout as NavigationLayoutConfig ) ===
					orientation
			);
		}
	);
}
