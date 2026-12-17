import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { useMemo } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { styles as stylesIcon } from '@wordpress/icons';

export interface Section {
	id: string;
	label: string;
	icon: React.JSX.Element;
}

/**
 * The id of the Styles section, which the editor adds to its own list of
 * sections because it owns the Styles interface.
 */
export const STYLES_SECTION_ID = 'styles';

/**
 * The id of the section with the overview of the site, which the page
 * registers.
 */
const OVERVIEW_SECTION_ID = 'overview';

/**
 * Whether the site has Styles to open. The editor offers Styles on the same
 * terms: a block theme, and a user who can edit its global styles.
 *
 * @return Whether it does, or `undefined` while that is being read.
 */
export function useCanEditGlobalStyles(): boolean | undefined {
	return useSelect( ( select ) => {
		const {
			getCurrentTheme,
			__experimentalGetCurrentGlobalStylesId,
			canUser,
		} = select( coreStore );
		const theme = getCurrentTheme() as
			{ is_block_theme?: boolean } | undefined;
		if ( ! theme ) {
			return undefined;
		}
		if ( ! theme.is_block_theme ) {
			return false;
		}
		const globalStylesId = __experimentalGetCurrentGlobalStylesId();
		if ( ! globalStylesId ) {
			return undefined;
		}
		return canUser( 'update', {
			kind: 'root',
			name: 'globalStyles',
			id: globalStylesId,
		} );
	}, [] );
}

/**
 * The site editor's sections, in the order the rail lists them: the views
 * the page registered, with Styles after the overview of the site.
 *
 * @param views The views the page registered.
 * @return The sections.
 */
export function useSections( views: Section[] ): Section[] {
	const canEditGlobalStyles = useCanEditGlobalStyles();

	return useMemo( () => {
		if ( ! canEditGlobalStyles ) {
			return views;
		}
		// Without an overview, Styles comes first.
		const stylesIndex =
			views.findIndex( ( { id } ) => id === OVERVIEW_SECTION_ID ) + 1;
		return [
			...views.slice( 0, stylesIndex ),
			{
				id: STYLES_SECTION_ID,
				label: __( 'Styles' ),
				icon: stylesIcon,
			},
			...views.slice( stylesIndex ),
		];
	}, [ views, canEditGlobalStyles ] );
}
