import type { KeyboardEvent } from 'react';
import { useEffect, useRef } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { focus } from '@wordpress/dom';
import { styles as stylesIcon } from '@wordpress/icons';
import { NavigableRegion } from '@wordpress/admin-ui';
import { ThemeProvider } from '@wordpress/theme';
import {
	// The rail is built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	IconButton,
} from '@wordpress/ui';
import type { useRail } from '../rail';
import { CONTENT_COLOR } from '../root/content-color';
import AdminGroup from './admin-group';
import { RAIL_ID, getViewItemId } from './constants';
import { RailGroup, tooltipPositioner } from './items';
import RecentGroup from './recent-group';
import { getRailToggle, useAdminBarToggle } from './use-admin-bar-toggle';
import styles from './style.module.scss';

type Rail = NonNullable< ReturnType< typeof useRail > >;

/**
 * The id of the Styles view, which the editor adds to the rail's views itself
 * because it owns the Styles interface.
 */
const STYLES_VIEW_ID = 'styles';

/**
 * The site editor's tools. Each one opens its view in a panel beside the
 * rail, inside the editor, where the inserter and List View also open.
 *
 * @param props      Component props.
 * @param props.rail The rail.
 */
function SiteEditorGroup( { rail }: { rail: Rail } ) {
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

	const items = [
		...( canEditGlobalStyles
			? [
					{
						id: STYLES_VIEW_ID,
						label: __( 'Styles' ),
						icon: stylesIcon,
					},
				]
			: [] ),
		...rail.views,
	];

	return (
		<RailGroup label={ __( 'Site editor' ) }>
			{ items.map( ( { id, label, icon } ) => (
				<IconButton
					key={ id }
					id={ getViewItemId( id ) }
					icon={ icon }
					label={ label }
					size="compact"
					variant="minimal"
					tone="neutral"
					aria-pressed={ rail.openViewId === id }
					positioner={ tooltipPositioner }
					onClick={ () =>
						rail.onChangeView( rail.openViewId === id ? null : id )
					}
				/>
			) ) }
		</RailGroup>
	);
}

/**
 * The rail at the start of the page, shown and hidden by the menu button in
 * the admin bar. Everything in it is about the site as a whole; the tools for
 * the document being edited stay in the editor.
 *
 * @param props           Component props.
 * @param props.rail      The rail.
 * @param props.isShown   Whether the rail is on screen.
 * @param props.hasEditor Whether the page shows the editor, which is where
 *                        the site editor's tools open.
 */
export default function SiteRail( {
	rail,
	isShown,
	hasEditor,
}: {
	rail: Rail;
	isShown: boolean;
	hasEditor: boolean;
} ) {
	const ref = useRef< HTMLElement >( null );
	useAdminBarToggle( isShown, rail.onToggle );

	// The toggle isn't next to the rail in the document: the admin bar comes
	// last in it. So showing the rail moves focus into it.
	const wasOpenRef = useRef( rail.isOpen );
	useEffect( () => {
		const wasOpen = wasOpenRef.current;
		wasOpenRef.current = rail.isOpen;
		if ( rail.isOpen && ! wasOpen && ref.current ) {
			focus.focusable.find( ref.current )[ 0 ]?.focus();
		}
	}, [ rail.isOpen ] );

	if ( ! isShown ) {
		return null;
	}

	// Escape hides the rail, unless something inside it took the key first:
	// a focused item's tooltip is dismissed by the first press, without
	// moving focus, and the rail by the next.
	const onKeyDown = ( event: KeyboardEvent< HTMLElement > ) => {
		// Menus opened from the rail render elsewhere in the document and
		// close themselves.
		if (
			event.key !== 'Escape' ||
			event.defaultPrevented ||
			! event.currentTarget.contains( event.target as Node )
		) {
			return;
		}
		event.preventDefault();
		rail.onClose();
		getRailToggle()?.focus();
	};

	return (
		<ThemeProvider color={ CONTENT_COLOR }>
			<NavigableRegion
				ref={ ref }
				id={ RAIL_ID }
				className={ styles.rail }
				ariaLabel={ __( 'Menu' ) }
				onKeyDown={ onKeyDown }
			>
				<AdminGroup />
				{ hasEditor && <SiteEditorGroup rail={ rail } /> }
				<RecentGroup />
			</NavigableRegion>
		</ThemeProvider>
	);
}
