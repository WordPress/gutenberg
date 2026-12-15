import {
	privateApis as blockEditorPrivateApis,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import { useSelect } from '@wordpress/data';
import type { ForwardedRef } from 'react';
import { unlock } from '../../lock-unlock';
import isNavigationMenuEditingEnabled from './is-enabled';
import NavigationMenuAppender from './appender';
import type { NavigationMenuAppenderProps } from './appender';

const { PrivateListView } = unlock( blockEditorPrivateApis );

function renderAppender(
	props: NavigationMenuAppenderProps & { ref?: ForwardedRef< HTMLElement > }
) {
	return <NavigationMenuAppender { ...props } />;
}

/**
 * The list view used to edit the items of a Navigation Menu.
 *
 * Shared by every surface that edits a menu's items, so they behave the same:
 * the Navigation screen in the Site Editor sidebar, the Navigation route in
 * the extensible site editor, and the List View tab in the Navigation block's
 * inspector controls.
 *
 * With the "Navigation menu editing prototypes" experiment off, this is a
 * plain `PrivateListView`.
 *
 * @param props                    Component props.
 * @param props.rootClientId       Client id of the Navigation block.
 * @param props.navigationClientId Client id of the Navigation block, when `rootClientId` points elsewhere (for example a Page List).
 */
export default function NavigationMenuListView( {
	rootClientId,
	navigationClientId = rootClientId,
	...listViewProps
}: {
	rootClientId: string;
	navigationClientId?: string;
	// Remaining props, passed to `PrivateListView`, whose props aren't
	// exported.
	[ key: string ]: any;
} ) {
	const isEnabled = isNavigationMenuEditingEnabled();
	// A menu that's only a Page List lists its pages as the menu's items,
	// without a row for the Page List itself. Editing them turns the Page
	// List into links, after which the menu is listed as usual.
	const listRootClientId = useSelect(
		( select ) => {
			const { getBlockOrder, getBlockName, getBlockCount } =
				select( blockEditorStore );
			const order = getBlockOrder( navigationClientId );
			return order.length === 1 &&
				getBlockName( order[ 0 ] ) === 'core/page-list' &&
				getBlockCount( order[ 0 ] ) > 0
				? order[ 0 ]
				: navigationClientId;
		},
		[ navigationClientId ]
	);

	if ( ! isEnabled ) {
		return (
			<PrivateListView
				rootClientId={ rootClientId }
				{ ...listViewProps }
			/>
		);
	}

	return (
		<PrivateListView
			{ ...listViewProps }
			rootClientId={ listRootClientId }
			renderAppender={ renderAppender }
			dropOnRowToNest
		/>
	);
}
