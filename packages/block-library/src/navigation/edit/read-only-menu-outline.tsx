import { useMemo } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';

export interface MenuOutlineItem {
	/** The text of the menu item. */
	label: string;
	/** Where the menu item links to, if it is a link. */
	url?: string;
	/** The items nested under the menu item, such as those of a submenu. */
	children: MenuOutlineItem[];
}

/**
 * Returns the text of a menu item, without the text of the items nested
 * under it.
 *
 * @param element The element of the menu item.
 * @return The text of the menu item.
 */
function getItemLabel( element: Element ) {
	const isListItem = element.tagName === 'LI';
	const isOwn = ( node: Element ) =>
		! isListItem || node.closest( 'li' ) === element;
	const hasText = ( node: Element ) => !! node.textContent?.trim();

	const labelElement =
		Array.from(
			element.querySelectorAll( '.wp-block-navigation-item__label' )
		).find( isOwn ) ??
		Array.from( element.querySelectorAll( 'a, button, label' ) ).find(
			( node ) => isOwn( node ) && hasText( node )
		);

	if ( labelElement ) {
		return labelElement.textContent?.trim() ?? '';
	}

	// The text of a list item would include the items nested under it.
	return isListItem ? '' : ( element.textContent?.trim() ?? '' );
}

/**
 * Returns where a menu item links to, without the links of the items nested
 * under it.
 *
 * @param element The element of the menu item.
 * @return The URL of the menu item, if it is a link.
 */
function getItemUrl( element: Element ) {
	const isListItem = element.tagName === 'LI';
	const link = Array.from( element.querySelectorAll( 'a[href]' ) ).find(
		( node ) => ! isListItem || node.closest( 'li' ) === element
	);
	return link?.getAttribute( 'href' ) || undefined;
}

/**
 * Returns a menu item, leaving out its URL when it isn't a link.
 *
 * @param element  The element of the menu item.
 * @param label    The text of the menu item.
 * @param children The items nested under the menu item.
 * @return The menu item.
 */
function getItem(
	element: Element,
	label: string,
	children: MenuOutlineItem[]
): MenuOutlineItem {
	const url = getItemUrl( element );
	return url ? { label, url, children } : { label, children };
}

function getItems( parent: Element, isTopLevel: boolean ): MenuOutlineItem[] {
	const items: MenuOutlineItem[] = [];

	for ( const child of Array.from( parent.children ) ) {
		if ( child.tagName === 'LI' ) {
			const label = getItemLabel( child );
			const children = getItems( child, false );
			if ( label || children.length ) {
				items.push(
					getItem( child, label || __( '(no label)' ), children )
				);
			}
		} else if ( child.querySelector( 'li' ) ) {
			// A list, or a wrapper around one.
			items.push( ...getItems( child, isTopLevel ) );
		} else if ( isTopLevel ) {
			// A block that isn't a list item, such as Site Title or Search.
			const label = getItemLabel( child );
			if ( label ) {
				items.push( getItem( child, label, [] ) );
			}
		}
	}

	return items;
}

/**
 * Returns the structure of a Navigation Menu from its rendered content: the
 * text of each menu item and where it links to, with the items of submenus
 * nested under their parent.
 *
 * @param content The rendered content of the Navigation Menu.
 * @return The menu items.
 */
export function getMenuOutline( content = '' ): MenuOutlineItem[] {
	const document = new window.DOMParser().parseFromString(
		content,
		'text/html'
	);
	return getItems( document.body, true );
}

function MenuOutlineList( {
	items,
	...props
}: { items: MenuOutlineItem[] } & React.ComponentProps< 'ul' > ) {
	return (
		<ul { ...props }>
			{ items.map( ( { label, url, children }, index ) => (
				<li key={ index }>
					{ label }
					{ url && (
						<span className="wp-block-navigation__read-only-menu-outline-url">
							{ url }
						</span>
					) }
					{ children.length > 0 && (
						<MenuOutlineList items={ children } />
					) }
				</li>
			) ) }
		</ul>
	);
}

interface ReadOnlyMenuOutlineProps {
	/** The rendered content of the Navigation Menu. */
	content?: string;
	/** The title of the Navigation Menu. */
	menuTitle?: string;
}

/**
 * Lists the items of a Navigation Menu that the user cannot edit, including
 * the items of its submenus and where each item links to. It shows the whole
 * menu at once, which the preview in the canvas only does as submenus are
 * opened.
 *
 * @param props           Component props.
 * @param props.content   The rendered content of the Navigation Menu.
 * @param props.menuTitle The title of the Navigation Menu.
 */
export default function ReadOnlyMenuOutline( {
	content,
	menuTitle,
}: ReadOnlyMenuOutlineProps ) {
	const items = useMemo( () => getMenuOutline( content ), [ content ] );

	if ( ! items.length ) {
		return null;
	}

	return (
		<MenuOutlineList
			className="wp-block-navigation__read-only-menu-outline"
			aria-label={ sprintf(
				/* translators: %s: The name of a menu. */
				__( 'Structure for Navigation Menu: %s' ),
				menuTitle || __( 'Untitled menu' )
			) }
			items={ items }
		/>
	);
}
