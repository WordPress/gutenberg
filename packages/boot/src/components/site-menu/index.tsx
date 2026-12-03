import { useSelect } from '@wordpress/data';
import { useMemo } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Icon, menu } from '@wordpress/icons';
import { store as coreDataStore } from '@wordpress/core-data';
import type { UnstableBase } from '@wordpress/core-data';
import {
	// The site editor rail is built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
import { store as bootStore } from '../../store';
import styles from './style.module.scss';

interface AdminMenuLink {
	label: string;
	url: string;
}

type AdminMenuEntry =
	| { type: 'separator' }
	| ( AdminMenuLink & { type: 'item'; children: AdminMenuLink[] } );

const isLink = ( value: any ): value is AdminMenuLink =>
	!! value &&
	typeof value.label === 'string' &&
	value.label !== '' &&
	typeof value.url === 'string';

/**
 * Reads wp-admin's menu, which the page prints as JSON when it has one.
 *
 * The data comes from the server, so anything that isn't the expected shape
 * is left out rather than trusted.
 *
 * @return The menu entries, or an empty list when the page has none.
 */
function readAdminMenu(): AdminMenuEntry[] {
	const element = document.getElementById( 'wp-admin-menu-data' );
	if ( ! element?.textContent ) {
		return [];
	}
	let data: unknown;
	try {
		data = JSON.parse( element.textContent );
	} catch {
		return [];
	}
	if ( ! Array.isArray( data ) ) {
		return [];
	}
	return data.flatMap( ( entry ): AdminMenuEntry[] => {
		if ( entry?.type === 'separator' ) {
			return [ { type: 'separator' } ];
		}
		const children: unknown = entry?.children;
		if ( entry?.type !== 'item' || ! isLink( entry ) ) {
			return [];
		}
		return [
			{
				type: 'item',
				label: entry.label,
				url: entry.url,
				children: Array.isArray( children )
					? children.filter( isLink )
					: [],
			},
		];
	} );
}

function SiteIcon() {
	const siteIconUrl = useSelect(
		( select ) =>
			select( coreDataStore ).getEntityRecord< UnstableBase >(
				'root',
				'__unstableBase',
				undefined
			)?.site_icon_url,
		[]
	);
	if ( siteIconUrl ) {
		return <img className={ styles.image } alt="" src={ siteIconUrl } />;
	}
	// Without a site icon, a menu icon: the WordPress logo is already in the
	// admin bar above.
	return <Icon className={ styles.icon } icon={ menu } size={ 24 } />;
}

/**
 * The site icon at the start of the editor header. It opens wp-admin's menu,
 * so the rest of wp-admin is a click away from the editor.
 */
export default function SiteMenu() {
	const dashboardLink = useSelect(
		( select ) => select( bootStore ).getDashboardLink(),
		[]
	);
	const entries = useMemo( readAdminMenu, [] );

	return (
		<Menu.Root>
			<Menu.Trigger
				className={ styles.trigger }
				aria-label={ __( 'Site menu' ) }
			>
				<SiteIcon />
			</Menu.Trigger>
			<Menu.Popup>
				{ ! entries.length && (
					<Menu.LinkItem href={ dashboardLink || '/' }>
						<Menu.ItemLabel>{ __( 'Dashboard' ) }</Menu.ItemLabel>
					</Menu.LinkItem>
				) }
				{ entries.map( ( entry, index ) => {
					if ( entry.type === 'separator' ) {
						return (
							<Menu.Separator key={ `separator-${ index }` } />
						);
					}
					if ( ! entry.children.length ) {
						return (
							<Menu.LinkItem key={ entry.url } href={ entry.url }>
								<Menu.ItemLabel>{ entry.label }</Menu.ItemLabel>
							</Menu.LinkItem>
						);
					}
					return (
						<Menu.SubmenuRoot key={ entry.url }>
							<Menu.SubmenuTrigger>
								<Menu.ItemLabel>{ entry.label }</Menu.ItemLabel>
							</Menu.SubmenuTrigger>
							<Menu.Popup>
								{ entry.children.map( ( child ) => (
									<Menu.LinkItem
										key={ child.url }
										href={ child.url }
									>
										<Menu.ItemLabel>
											{ child.label }
										</Menu.ItemLabel>
									</Menu.LinkItem>
								) ) }
							</Menu.Popup>
						</Menu.SubmenuRoot>
					);
				} ) }
			</Menu.Popup>
		</Menu.Root>
	);
}
