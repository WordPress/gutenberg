import { useSettings } from '@wordpress/block-editor';
import { privateApis as globalStylesEnginePrivateApis } from '@wordpress/global-styles-engine';
import { unlock } from '../../lock-unlock';
import type { NavigationLayoutConfig } from '../types';

const { getResponsiveMediaQueries } = unlock( globalStylesEnginePrivateApis );

/**
 * Checks whether a Navigation block is vertical on every viewport, as a
 * viewport can override the orientation of the base layout.
 *
 * @param layout Base layout configuration.
 * @param style  Block style attribute.
 * @return Whether the menu is vertical on every viewport.
 */
export default function useIsVerticalOnEveryViewport(
	layout?: NavigationLayoutConfig,
	style?: object
): boolean {
	const [ viewportSettings ] = useSettings( 'viewport' );
	if ( layout?.orientation !== 'vertical' ) {
		return false;
	}

	const viewportStyles = style as
		Record< string, { layout?: unknown } | undefined > | undefined;
	return Object.keys( getResponsiveMediaQueries( viewportSettings ) ).every(
		( viewport ) => {
			const viewportLayout = viewportStyles?.[ viewport ]?.layout;
			return (
				! viewportLayout ||
				typeof viewportLayout !== 'object' ||
				! Object.hasOwn( viewportLayout, 'orientation' ) ||
				( viewportLayout as NavigationLayoutConfig ).orientation ===
					'vertical'
			);
		}
	);
}
