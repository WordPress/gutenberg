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
const STYLES_SECTION_ID = 'styles';

/**
 * The site editor's sections, in the order the rail lists them: Styles, then
 * the views the page registered.
 *
 * @param views The views the page registered.
 * @return The sections.
 */
export function useSections( views: Section[] ): Section[] {
	// The editor offers Styles on the same terms: a block theme, and a user
	// who can edit its global styles.
	const canEditGlobalStyles = useSelect( ( select ) => {
		const {
			getCurrentTheme,
			__experimentalGetCurrentGlobalStylesId,
			canUser,
		} = select( coreStore );
		const isBlockTheme = (
			getCurrentTheme() as { is_block_theme?: boolean } | undefined
		 )?.is_block_theme;
		const globalStylesId = __experimentalGetCurrentGlobalStylesId();
		return (
			!! isBlockTheme &&
			!! globalStylesId &&
			!! canUser( 'update', {
				kind: 'root',
				name: 'globalStyles',
				id: globalStylesId,
			} )
		);
	}, [] );

	return useMemo( () => {
		if ( ! canEditGlobalStyles ) {
			return views;
		}
		return [
			{
				id: STYLES_SECTION_ID,
				label: __( 'Styles' ),
				icon: stylesIcon,
			},
			...views,
		];
	}, [ views, canEditGlobalStyles ] );
}
