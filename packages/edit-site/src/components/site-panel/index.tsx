import { useMemo } from '@wordpress/element';
import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { __ } from '@wordpress/i18n';
import { page, styles } from '@wordpress/icons';
import PagesView from './pages';
import StylesView from './styles';

/**
 * The views of the site editor's Site panel: the site's pages, and its
 * styles for anyone who can change them.
 *
 * @return The views, in the rail's order.
 */
export function useSitePanelViews() {
	const canEditStyles = useSelect( ( select ) => {
		const {
			getCurrentTheme,
			__experimentalGetCurrentGlobalStylesId,
			canUser,
		} = select( coreStore );
		const globalStylesId = __experimentalGetCurrentGlobalStylesId();
		return (
			!! getCurrentTheme()?.is_block_theme &&
			!! globalStylesId &&
			!! canUser( 'update', {
				kind: 'root',
				name: 'globalStyles',
				id: globalStylesId,
			} )
		);
	}, [] );

	return useMemo(
		() => [
			{
				id: 'pages',
				label: __( 'Pages' ),
				icon: page,
				component: PagesView,
			},
			...( canEditStyles
				? [
						{
							id: 'styles',
							label: __( 'Styles' ),
							icon: styles,
							component: StylesView,
						},
					]
				: [] ),
		],
		[ canEditStyles ]
	);
}
