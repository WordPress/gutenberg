import clsx from 'clsx';
import { MenuGroup, MenuItem } from '@wordpress/components';
import { useRefEffect } from '@wordpress/compose';
import { focus } from '@wordpress/dom';
import { Children, Fragment, isValidElement } from '@wordpress/element';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
import type { ComponentProps, ReactNode, Ref } from 'react';
import { BlockSettingsMenuItem, MENU_ITEM_ATTRIBUTE } from './menu-item';

const LEGACY_ITEMS_CLASS = 'block-editor-block-settings-menu__legacy-items';

/**
 * Whether an element of the menu is a legacy item. A component the menu can't
 * look into may also render a `BlockSettingsMenuItem`, which isn't.
 *
 * @param element The element.
 */
function isLegacyItem( element: Element ) {
	return (
		!! element.closest( `.${ LEGACY_ITEMS_CLASS }` ) &&
		! element.closest( `[${ MENU_ITEM_ATTRIBUTE }]` )
	);
}

/**
 * Holds a fill the menu can't convert, such as a component of a plugin's own.
 * Legacy items in it keep the look of the legacy menu, and
 * `useLegacyItemsNavigation` brings them into the menu's keyboard navigation.
 *
 * @param props
 * @param props.children The fill.
 */
function LegacyMenuItems( { children }: { children: ReactNode } ) {
	// The items of the menu aren't tabbable. If the legacy ones were, the menu
	// would focus the first of them when it's opened with a click.
	const ref = useRefEffect( ( node: HTMLElement ) => {
		focus.focusable
			.find( node )
			.filter( isLegacyItem )
			.forEach( ( element ) => {
				element.tabIndex = -1;
			} );
	}, [] );

	return (
		<div
			ref={ ref }
			className={ clsx(
				LEGACY_ITEMS_CLASS,
				// The legacy items are only styled within these.
				'components-dropdown__content',
				'components-dropdown-menu__menu'
			) }
		>
			{ children }
		</div>
	);
}

/**
 * Converts the fills of a slot in the menu to menu parts. The legacy
 * `MenuItem` and `MenuGroup` become items and groups of the menu, Fragments
 * and arrays are converted item by item, and anything else is left to
 * `LegacyMenuItems`.
 *
 * @param nodes The fills.
 *
 * @return The fills as menu parts.
 */
export function toMenuParts( nodes: ReactNode ): ReactNode {
	return Children.map( nodes, ( node ) => {
		if (
			node === null ||
			node === undefined ||
			typeof node === 'boolean'
		) {
			return null;
		}

		if ( ! isValidElement< { children?: ReactNode } >( node ) ) {
			return <LegacyMenuItems>{ node }</LegacyMenuItems>;
		}

		if ( node.type === Fragment ) {
			return toMenuParts( node.props.children );
		}

		if ( node.type === MenuItem ) {
			const itemProps = { ...node.props } as ComponentProps<
				typeof BlockSettingsMenuItem
			>;
			// React 18 keeps the ref on the element and not in its props.
			const { ref = ( node as { ref?: Ref< HTMLDivElement > } ).ref } =
				itemProps;
			return <BlockSettingsMenuItem { ...itemProps } ref={ ref } />;
		}

		if ( node.type === MenuGroup ) {
			const { label } = node.props as ComponentProps< typeof MenuGroup >;
			return (
				<Menu.Group>
					{ label && <Menu.GroupLabel>{ label }</Menu.GroupLabel> }
					{ toMenuParts( node.props.children ) }
				</Menu.Group>
			);
		}

		if ( node.type === BlockSettingsMenuItem ) {
			return node;
		}

		return <LegacyMenuItems>{ node }</LegacyMenuItems>;
	} );
}

/**
 * The elements the arrow keys move through, in order: the items of the menu,
 * and every focusable element of its legacy items.
 *
 * @param menu The menu.
 */
function getNavigableElements( menu: HTMLElement ) {
	const elements: HTMLElement[] = [];
	menu.querySelectorAll< HTMLElement >(
		`[role^="menuitem"], .${ LEGACY_ITEMS_CLASS }`
	).forEach( ( element ) => {
		if ( element.classList.contains( LEGACY_ITEMS_CLASS ) ) {
			elements.push( ...focus.focusable.find( element ) );
		} else if (
			! element.closest( `.${ LEGACY_ITEMS_CLASS }` ) &&
			element.closest( '[role="menu"]' ) === menu
		) {
			elements.push( element );
		}
	} );
	return elements;
}

/**
 * Lets the arrow keys, Home and End reach the legacy items of the menu, which
 * the menu doesn't know about. Moves between the menu's own items are left to
 * the menu, which follows the focus when it comes back to one of them.
 *
 * @return The ref of the menu's popup.
 */
export function useLegacyItemsNavigation() {
	return useRefEffect( ( menu: HTMLElement ) => {
		function onKeyDown( event: KeyboardEvent ) {
			if (
				! [ 'ArrowDown', 'ArrowUp', 'Home', 'End' ].includes(
					event.key
				) ||
				! menu.querySelector( `.${ LEGACY_ITEMS_CLASS }` )
			) {
				return;
			}

			const elements = getNavigableElements( menu );
			const activeElement = menu.ownerDocument.activeElement;
			const index = elements.findIndex(
				( element ) => element === activeElement
			);
			if ( index === -1 ) {
				return;
			}

			const lastIndex = elements.length - 1;
			const nextIndex = {
				ArrowDown: index === lastIndex ? 0 : index + 1,
				ArrowUp: index === 0 ? lastIndex : index - 1,
				Home: 0,
				End: lastIndex,
			}[ event.key ] as number;
			const next = elements[ nextIndex ];
			if (
				! isLegacyItem( elements[ index ] ) &&
				! isLegacyItem( next )
			) {
				return;
			}

			event.preventDefault();
			event.stopPropagation();
			next.focus();
		}

		menu.addEventListener( 'keydown', onKeyDown, true );
		return () => menu.removeEventListener( 'keydown', onKeyDown, true );
	}, [] );
}
