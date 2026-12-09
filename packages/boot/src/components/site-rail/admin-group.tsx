import { useSelect } from '@wordpress/data';
import { useMemo } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import {
	brush,
	chevronDown,
	comment,
	dashboard,
	media,
	page,
	people,
	pin,
	plugins,
	settings,
	tool,
} from '@wordpress/icons';
import {
	// The rail is built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	ButtonLink,
	// eslint-disable-next-line @wordpress/use-recommended-components
	IconButton,
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
import { store as bootStore } from '../../store';
import { wrapIcon } from '../navigation/items';
import { readAdminMenu } from './admin-menu';
import type { AdminMenuEntry, AdminMenuItem } from './admin-menu';
import { RailGroup, RailLink, tooltipPositioner } from './items';
import styles from './style.module.scss';

/**
 * How many of wp-admin's sections show in the rail. The rest are behind More.
 */
const VISIBLE_ITEMS = 4;

/**
 * wp-admin's own sections register a Dashicon. The rail draws them with the
 * icons the editor uses, and keeps whatever a plugin registered for its own.
 */
const CORE_ICONS: Record< string, React.JSX.Element > = {
	'dashicons-dashboard': dashboard,
	'dashicons-admin-post': pin,
	'dashicons-admin-media': media,
	'dashicons-admin-page': page,
	'dashicons-admin-comments': comment,
	'dashicons-admin-appearance': brush,
	'dashicons-admin-plugins': plugins,
	'dashicons-admin-users': people,
	'dashicons-admin-tools': tool,
	'dashicons-admin-settings': settings,
};

function AdminIcon( { icon }: { icon: string } ) {
	const coreIcon = CORE_ICONS[ icon ];
	if ( coreIcon ) {
		return <ButtonLink.Icon icon={ coreIcon } />;
	}
	if ( /^https?:/.test( icon ) ) {
		return <img className={ styles.image } src={ icon } alt="" />;
	}
	// A Dashicon or an inline image, or wp-admin's own default without one.
	return wrapIcon( icon || 'dashicons-admin-generic' );
}

/**
 * Splits wp-admin's menu into the sections the rail shows and the entries
 * left for the More menu, which never starts with a separator.
 *
 * @param entries wp-admin's menu.
 * @return The sections to show, and the rest.
 */
function splitEntries( entries: AdminMenuEntry[] ) {
	const visible: AdminMenuItem[] = [];
	let index = 0;
	for (
		;
		index < entries.length && visible.length < VISIBLE_ITEMS;
		index++
	) {
		const entry = entries[ index ];
		if ( entry.type === 'item' ) {
			visible.push( entry );
		}
	}
	const rest = entries.slice( index );
	while ( rest[ 0 ]?.type === 'separator' ) {
		rest.shift();
	}
	return { visible, rest };
}

/**
 * The rest of wp-admin's menu, with each section's screens in a submenu.
 *
 * @param props         Component props.
 * @param props.entries The entries the rail has no room for.
 */
function MoreMenu( { entries }: { entries: AdminMenuEntry[] } ) {
	return (
		<Menu.Root>
			<Menu.Trigger
				render={
					<IconButton
						icon={ chevronDown }
						label={ __( 'More' ) }
						size="compact"
						variant="minimal"
						tone="neutral"
						positioner={ tooltipPositioner }
					/>
				}
			/>
			<Menu.Popup>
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

/**
 * wp-admin's sections, as the current user sees them in its menu. Each one
 * leaves the editor for that screen, which stays the place to manage the
 * site's content.
 */
export default function AdminGroup() {
	const dashboardLink = useSelect(
		( select ) => select( bootStore ).getDashboardLink(),
		[]
	);
	const { visible, rest } = useMemo(
		() => splitEntries( readAdminMenu() ),
		[]
	);

	return (
		<RailGroup label={ __( 'WordPress admin' ) }>
			{ ! visible.length && (
				<RailLink
					href={ dashboardLink || '/' }
					label={ __( 'Dashboard' ) }
				>
					<ButtonLink.Icon icon={ dashboard } />
				</RailLink>
			) }
			{ visible.map( ( item ) => (
				<RailLink
					key={ item.url }
					href={ item.url }
					label={ item.label }
				>
					<AdminIcon icon={ item.icon } />
				</RailLink>
			) ) }
			{ rest.length > 0 && <MoreMenu entries={ rest } /> }
		</RailGroup>
	);
}
