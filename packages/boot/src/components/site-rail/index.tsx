import type { KeyboardEvent, ReactNode } from 'react';
import { useEffect, useRef } from '@wordpress/element';
import { __, isRTL } from '@wordpress/i18n';
import { focus } from '@wordpress/dom';
import { NavigableRegion } from '@wordpress/admin-ui';
import { ThemeProvider } from '@wordpress/theme';
import {
	// The rail is built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	IconButton,
	Tooltip,
} from '@wordpress/ui';
import type { useRail } from '../rail';
import { CONTENT_COLOR } from '../root/content-color';
import { RAIL_ID, getViewItemId } from './constants';
import { getAdminBarToggle, useAdminBarToggle } from './use-admin-bar-toggle';
import styles from './style.module.scss';

type Rail = NonNullable< ReturnType< typeof useRail > >;

/**
 * Where a rail item's tooltip goes: beside the rail, over the canvas.
 */
const tooltipPositioner = (
	<Tooltip.Positioner side={ isRTL() ? 'left' : 'right' } />
);

/**
 * A section of the rail. Each one holds items of one kind, so that what
 * leaves the editor and what stays in it are told apart.
 *
 * @param props          Component props.
 * @param props.label    The section's name, for assistive technology.
 * @param props.children The section's items.
 */
function RailGroup( {
	label,
	children,
}: {
	label: string;
	children: ReactNode;
} ) {
	return (
		<div role="group" aria-label={ label } className={ styles.group }>
			{ children }
		</div>
	);
}

/**
 * The site editor's tools. Each one opens its view in a panel beside the
 * rail, inside the editor, where the inserter and List View also open.
 *
 * @param props      Component props.
 * @param props.rail The rail.
 */
function SiteEditorGroup( { rail }: { rail: Rail } ) {
	return (
		<RailGroup label={ __( 'Site editor' ) }>
			{ rail.views.map( ( view ) => (
				<IconButton
					key={ view.id }
					id={ getViewItemId( view.id ) }
					icon={ view.icon }
					label={ view.label }
					size="compact"
					variant="minimal"
					tone="neutral"
					aria-pressed={ rail.openViewId === view.id }
					positioner={ tooltipPositioner }
					onClick={ () =>
						rail.onChangeView(
							rail.openViewId === view.id ? null : view.id
						)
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
 * @param props         Component props.
 * @param props.rail    The rail.
 * @param props.isShown Whether the rail is on screen.
 */
export default function SiteRail( {
	rail,
	isShown,
}: {
	rail: Rail;
	isShown: boolean;
} ) {
	const ref = useRef< HTMLElement >( null );
	// The toggle sits in the admin bar, which comes last in the document, so
	// showing the rail from it moves focus into the rail.
	const shouldFocusRef = useRef( false );

	useAdminBarToggle( rail.isOpen, () => {
		shouldFocusRef.current = ! rail.isOpen;
		rail.onToggle();
	} );

	useEffect( () => {
		if ( ! isShown || ! shouldFocusRef.current || ! ref.current ) {
			return;
		}
		shouldFocusRef.current = false;
		focus.focusable.find( ref.current )[ 0 ]?.focus();
	}, [ isShown ] );

	if ( ! isShown ) {
		return null;
	}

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
		rail.onToggle();
		getAdminBarToggle()?.focus();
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
				<SiteEditorGroup rail={ rail } />
			</NavigableRegion>
		</ThemeProvider>
	);
}
