import { useSelect } from '@wordpress/data';
import { createPortal, useLayoutEffect, useMemo } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import {
	// The rail and its menu are built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
import { store as bootStore } from '../../store';
import { getAdminBarItem, getWordPressLogoItem } from './admin-bar';
import { readAdminMenu, readWordPressLinks } from './admin-menu';
import type { AdminMenuLink } from './admin-menu';
import { MENU_TRIGGER_ID } from './constants';
import styles from './style.module.scss';

function Links( { links }: { links: AdminMenuLink[] } ) {
	return links.map( ( { label, url } ) => (
		<Menu.LinkItem key={ url } href={ url }>
			<Menu.ItemLabel>{ label }</Menu.ItemLabel>
		</Menu.LinkItem>
	) );
}

/**
 * wp-admin's sections, as the current user sees them in its menu. Every one
 * leaves the editor, for the section's first screen.
 */
function AdminLinks() {
	const entries = useMemo( readAdminMenu, [] );
	const dashboardLink = useSelect(
		( select ) => select( bootStore ).getDashboardLink(),
		[]
	);

	if ( ! entries.length ) {
		return (
			<Menu.LinkItem href={ dashboardLink || 'index.php' }>
				<Menu.ItemLabel>{ __( 'Dashboard' ) }</Menu.ItemLabel>
			</Menu.LinkItem>
		);
	}

	return entries.map( ( entry, index ) => {
		if ( entry.type === 'separator' ) {
			return <Menu.Separator key={ `separator-${ index }` } />;
		}
		return (
			<Menu.LinkItem key={ entry.url } href={ entry.url }>
				<Menu.ItemLabel>{ entry.label }</Menu.ItemLabel>
			</Menu.LinkItem>
		);
	} );
}

/**
 * The links about WordPress that the admin bar has under its logo, in a
 * submenu after wp-admin's sections.
 */
function WordPressLinks() {
	const groups = useMemo( readWordPressLinks, [] );
	if ( ! groups.length ) {
		return null;
	}
	return (
		<>
			<Menu.Separator />
			<Menu.SubmenuRoot>
				<Menu.SubmenuTrigger>
					<Menu.ItemLabel>WordPress</Menu.ItemLabel>
				</Menu.SubmenuTrigger>
				<Menu.Popup>
					{ groups.map( ( links, index ) => [
						index > 0 && (
							<Menu.Separator key={ `separator-${ index }` } />
						),
						<Links key={ index } links={ links } />,
					] ) }
				</Menu.Popup>
			</Menu.SubmenuRoot>
		</>
	);
}

/**
 * What the site editor's menu holds: the way out to wp-admin, and links
 * about WordPress. The site editor's own sections are in the rail.
 */
export function SiteMenuPopup() {
	return (
		<Menu.Popup
			className={ styles.menu }
			positioner={ <Menu.Positioner side="bottom" align="start" /> }
		>
			<AdminLinks />
			<WordPressLinks />
		</Menu.Popup>
	);
}

/**
 * The site editor's menu, opened from the button at the start of the admin
 * bar. The page prints a placeholder for the button there; this draws the
 * working one in its place.
 *
 * @param props           Component props.
 * @param props.isEditing Whether the editor is on screen. The admin bar's
 *                        WordPress logo steps aside while it is, since this
 *                        menu holds the same links.
 */
export function AdminBarMenu( { isEditing }: { isEditing: boolean } ) {
	const item = useMemo( getAdminBarItem, [] );

	// The logo is only put away when this menu is there to take its place.
	const hasItem = !! item;
	useLayoutEffect( () => {
		const logo = getWordPressLogoItem();
		if ( ! logo || ! hasItem || ! isEditing ) {
			return;
		}
		logo.hidden = true;
		return () => {
			logo.hidden = false;
		};
	}, [ hasItem, isEditing ] );

	// The placeholder gives way to the button drawn below.
	useLayoutEffect( () => {
		if ( ! item ) {
			return;
		}
		Array.from( item.children ).forEach( ( child ) => {
			if ( child.id !== MENU_TRIGGER_ID ) {
				child.remove();
			}
		} );
	}, [ item ] );

	if ( ! item ) {
		return null;
	}

	return createPortal(
		<Menu.Root>
			<Menu.Trigger
				nativeButton={ false }
				render={
					// The admin bar is a menu, and this is one of its items,
					// as the placeholder was.
					<div
						id={ MENU_TRIGGER_ID }
						className="ab-item ab-empty-item"
						role="menuitem"
					/>
				}
			>
				<span className="ab-icon" aria-hidden="true" />
				<span className="screen-reader-text">{ __( 'Menu' ) }</span>
			</Menu.Trigger>
			<SiteMenuPopup />
		</Menu.Root>,
		item
	);
}
