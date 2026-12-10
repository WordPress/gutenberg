import { useSelect } from '@wordpress/data';
import { createPortal, useLayoutEffect, useMemo } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import {
	// The rail and its menu are built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
import { store as bootStore } from '../../store';
import type { useRail } from '../rail';
import { getAdminBarItem } from './admin-bar';
import { readAdminMenu, readWordPressLinks } from './admin-menu';
import type { AdminMenuLink } from './admin-menu';
import { MENU_TRIGGER_ID } from './constants';
import { useSections } from './use-sections';
import styles from './style.module.scss';

type Rail = NonNullable< ReturnType< typeof useRail > >;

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
 * The links about WordPress that the admin bar has under its logo.
 */
function WordPressLinks() {
	const groups = useMemo( readWordPressLinks, [] );
	if ( ! groups.length ) {
		return null;
	}
	return (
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
	);
}

/**
 * What the site editor's menu holds: the way out to wp-admin, the site
 * editor's sections, links about WordPress, and whether the sections stay
 * on screen in the rail.
 *
 * @param props           Component props.
 * @param props.rail      The rail.
 * @param props.hasEditor Whether the page shows the editor, which is where
 *                        the sections open.
 */
export function SiteMenuPopup( {
	rail,
	hasEditor,
}: {
	rail: Rail;
	hasEditor: boolean;
} ) {
	const sections = useSections( rail.views );
	return (
		<Menu.Popup
			className={ styles.menu }
			positioner={ <Menu.Positioner side="bottom" align="start" /> }
		>
			<AdminLinks />
			{ hasEditor && <Menu.Separator /> }
			{ hasEditor &&
				sections.map( ( { id, label, icon } ) => (
					<Menu.Item
						key={ id }
						prefix={ <Menu.PrefixIcon icon={ icon } /> }
						onClick={ () => rail.onChangeView( id ) }
					>
						<Menu.ItemLabel>{ label }</Menu.ItemLabel>
					</Menu.Item>
				) ) }
			<Menu.Separator />
			<WordPressLinks />
			<Menu.CheckboxItem
				checked={ rail.isOpen }
				onCheckedChange={ rail.onSetIsOpen }
			>
				<Menu.ItemLabel>
					{ __( 'Keep editor sections visible' ) }
				</Menu.ItemLabel>
			</Menu.CheckboxItem>
		</Menu.Popup>
	);
}

/**
 * The site editor's menu, opened from the button at the start of the admin
 * bar. The page prints a placeholder for the button there; this draws the
 * working one in its place.
 *
 * @param props           Component props.
 * @param props.rail      The rail.
 * @param props.hasEditor Whether the page shows the editor.
 */
export function AdminBarMenu( {
	rail,
	hasEditor,
}: {
	rail: Rail;
	hasEditor: boolean;
} ) {
	const item = useMemo( getAdminBarItem, [] );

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
			<SiteMenuPopup rail={ rail } hasEditor={ hasEditor } />
		</Menu.Root>,
		item
	);
}
