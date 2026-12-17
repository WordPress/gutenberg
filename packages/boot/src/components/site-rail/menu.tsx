import { useSelect } from '@wordpress/data';
import {
	createPortal,
	useLayoutEffect,
	useMemo,
	useState,
} from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { menu } from '@wordpress/icons';
import { useNavigate } from '@wordpress/route';
import {
	Icon,
	// The rail and its menu are built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
import { store as bootStore } from '../../store';
import type { useRail } from '../rail';
import { AdminIcon } from './admin-icon';
import { getAdminBarItem, getWordPressLogoItem } from './admin-bar';
import { isAdminUrl, readAdminMenu, readWordPressLinks } from './admin-menu';
import type { AdminMenuLink, AdminMenuSection } from './admin-menu';
import { MENU_TRIGGER_ID } from './constants';
import { getDocumentIcon } from './document-icon';
import { useRecentDocuments } from './use-recent-documents';
import { useSections } from './use-sections';
import styles from './style.module.scss';

type Rail = NonNullable< ReturnType< typeof useRail > >;

interface SiteMenuProps {
	rail: Rail;
	/**
	 * Whether the menu lists the site editor's sections: the page shows the
	 * editor, which is where they open.
	 */
	hasSections: boolean;
}

/**
 * The documents that were edited most recently, in a submenu, for going back
 * to editing one. Each has the icon of its kind, and the one that is open has
 * a check. Choosing one closes the section that is open.
 *
 * @param props      Component props.
 * @param props.rail The rail.
 */
function RecentDocuments( { rail }: { rail: Rail } ) {
	const documents = useRecentDocuments();
	const navigate = useNavigate();

	if ( ! documents.length ) {
		return null;
	}

	return (
		<>
			<Menu.SubmenuRoot>
				<Menu.SubmenuTrigger>
					<Menu.ItemLabel>{ __( 'Recently edited' ) }</Menu.ItemLabel>
				</Menu.SubmenuTrigger>
				<Menu.Popup className={ styles.menu }>
					{ documents.map(
						( { key, postType, title, to, isCurrent } ) => (
							<Menu.CheckboxItem
								key={ key }
								checked={ isCurrent }
								// It opens a document, rather than turning
								// something on.
								closeOnClick
								prefix={
									<Menu.PrefixIcon
										icon={ getDocumentIcon( postType ) }
									/>
								}
								onClick={ () => {
									rail.onChangeView( null );
									navigate( { to } );
								} }
							>
								<Menu.ItemLabel>{ title }</Menu.ItemLabel>
							</Menu.CheckboxItem>
						)
					) }
				</Menu.Popup>
			</Menu.SubmenuRoot>
			<Menu.Separator />
		</>
	);
}

/**
 * The site editor's sections, as the rail has them. Each one opens in a panel beside the
 * editor.
 *
 * @param props      Component props.
 * @param props.rail The rail.
 */
function Sections( { rail }: { rail: Rail } ) {
	const sections = useSections( rail.views );

	if ( ! sections.length ) {
		return null;
	}

	return (
		<>
			<Menu.Group aria-label={ __( 'Site editor' ) }>
				{ sections.map( ( { id, label, icon } ) => (
					<Menu.Item
						key={ id }
						prefix={ <Menu.PrefixIcon icon={ icon } /> }
						onClick={ () => rail.onChangeView( id ) }
					>
						<Menu.ItemLabel>{ label }</Menu.ItemLabel>
					</Menu.Item>
				) ) }
			</Menu.Group>
			<Menu.Separator />
		</>
	);
}

/**
 * Links that leave the editor. One that also leaves wp-admin opens in a new
 * tab, and has the icon that says so.
 *
 * @param props       Component props.
 * @param props.links The links.
 */
function Links( { links }: { links: AdminMenuLink[] } ) {
	return links.map( ( { label, url } ) => (
		<Menu.LinkItem
			key={ url }
			href={ url }
			openInNewTab={ ! isAdminUrl( url ) }
		>
			<Menu.ItemLabel>{ label }</Menu.ItemLabel>
		</Menu.LinkItem>
	) );
}

/**
 * One of wp-admin's sections. One with several screens has them in a submenu,
 * and any other is a link to its only screen. Either way it leaves the editor.
 *
 * @param props         Component props.
 * @param props.section The section.
 */
function AdminSection( {
	section: { label, url, icon, children },
}: {
	section: AdminMenuSection;
} ) {
	const prefix = <AdminIcon icon={ icon } />;

	if ( children.length < 2 ) {
		return (
			<Menu.LinkItem
				href={ url }
				openInNewTab={ ! isAdminUrl( url ) }
				prefix={ prefix }
			>
				<Menu.ItemLabel>{ label }</Menu.ItemLabel>
			</Menu.LinkItem>
		);
	}

	return (
		<Menu.SubmenuRoot>
			<Menu.SubmenuTrigger prefix={ prefix }>
				<Menu.ItemLabel>{ label }</Menu.ItemLabel>
			</Menu.SubmenuTrigger>
			<Menu.Popup className={ styles.menu }>
				<Links links={ children } />
			</Menu.Popup>
		</Menu.SubmenuRoot>
	);
}

/**
 * wp-admin's sections, as the current user sees them in its menu.
 */
function AdminSections() {
	const sections = useMemo( readAdminMenu, [] );
	const dashboardLink = useSelect(
		( select ) => select( bootStore ).getDashboardLink(),
		[]
	);

	return (
		<>
			<Menu.Group aria-label={ __( 'Admin' ) }>
				{ sections.map( ( section ) => (
					<AdminSection key={ section.url } section={ section } />
				) ) }
				{ /* A page that prints no menu still has the way out. */ }
				{ ! sections.length && (
					<AdminSection
						section={ {
							label: __( 'Dashboard' ),
							url: dashboardLink || 'index.php',
							icon: 'dashicons-dashboard',
							children: [],
						} }
					/>
				) }
			</Menu.Group>
			<Menu.Separator />
		</>
	);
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
			<Menu.Separator />
		</>
	);
}

/**
 * What the site editor's menu holds: the documents edited most recently, the
 * site editor's sections, wp-admin's, links about WordPress, and the choice
 * to keep the first two on screen, in a rail.
 *
 * @param props             Component props.
 * @param props.rail        The rail.
 * @param props.hasSections Whether the menu lists the site editor's sections.
 */
export function SiteMenuPopup( { rail, hasSections }: SiteMenuProps ) {
	return (
		<Menu.Popup
			className={ styles.menu }
			positioner={ <Menu.Positioner side="bottom" align="start" /> }
		>
			<RecentDocuments rail={ rail } />
			{ hasSections && <Sections rail={ rail } /> }
			<AdminSections />
			<WordPressLinks />
			<Menu.CheckboxItem
				checked={ rail.isPinned }
				onCheckedChange={ () => rail.onTogglePinned() }
			>
				<Menu.ItemLabel>
					{ __( 'Keep the navigation bar visible' ) }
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
 * @param props             Component props.
 * @param props.rail        The rail.
 * @param props.hasSections Whether the menu lists the site editor's sections.
 * @param props.isEditing   Whether the editor is on screen. The admin bar's
 *                          WordPress logo steps aside while it is, since
 *                          this menu holds the same links.
 */
export function AdminBarMenu( {
	rail,
	hasSections,
	isEditing,
}: SiteMenuProps & { isEditing: boolean } ) {
	const item = useMemo( getAdminBarItem, [] );
	const [ isOpen, setIsOpen ] = useState( false );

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

	// wp-admin marks an item of the bar whose menu is open with this class,
	// and the admin color scheme draws it. The button is drawn the same way.
	useLayoutEffect( () => {
		item?.classList.toggle( 'hover', isOpen );
		return () => item?.classList.remove( 'hover' );
	}, [ item, isOpen ] );

	if ( ! item ) {
		return null;
	}

	return createPortal(
		<Menu.Root open={ isOpen } onOpenChange={ setIsOpen }>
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
				{ /* The icon the rail's buttons are drawn with, as the placeholder's is. */ }
				<Icon icon={ menu } aria-hidden="true" focusable="false" />
				<span className="screen-reader-text">{ __( 'Menu' ) }</span>
			</Menu.Trigger>
			<SiteMenuPopup rail={ rail } hasSections={ hasSections } />
		</Menu.Root>,
		item
	);
}
