import clsx from 'clsx';
import {
	// The design system's tree. The editor's List View is built with it too.
	__experimentalTreeGrid as TreeGrid,
	__experimentalTreeGridCell as TreeGridCell,
	__experimentalTreeGridRow as TreeGridRow,
} from '@wordpress/components';
import { store as coreStore } from '@wordpress/core-data';
import { useRegistry, useSelect } from '@wordpress/data';
import {
	Fragment,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { __, isRTL } from '@wordpress/i18n';
import {
	category,
	chevronDownSmall,
	chevronLeftSmall,
	chevronRightSmall,
	cog,
	customLink,
	home,
	page as pageIcon,
	pin,
	sites,
	tag,
} from '@wordpress/icons';
import {
	Link as RouteLink,
	privateApis as routePrivateApis,
} from '@wordpress/route';
import { unlock } from '@wordpress/routes-lock-unlock';
import { store as bootStore } from '@wordpress/boot';
import { ThemeProvider } from '@wordpress/theme';
import {
	Badge,
	EmptyState,
	Icon,
	// The rail's views are built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	IconButton,
	Link,
	Spinner,
	Text,
} from '@wordpress/ui';
import styles from './list.module.scss';
import { HomepageSettings } from './homepage-settings';
import { useSelectedSeed } from './row';
import { getHeaderItems } from './site-tree';
import type {
	DocumentRecord,
	GetDocument,
	PageRecord,
	SiteTreeItem,
} from './site-tree';

const { useLocation } = unlock( routePrivateApis );

const HOME_KEY = 'home';

const PAGES_QUERY = {
	per_page: -1,
	status: [ 'publish', 'future', 'draft', 'pending', 'private' ],
	orderby: 'menu_order',
	order: 'asc',
	_fields: 'id,title,parent,status,menu_order',
};

const ICONS: Record< string, React.JSX.Element > = {
	page: pageIcon,
	post: pin,
	category,
	tag,
};

// WordPress only shows a menu's link to a page once the page is published.
const getStatusLabel = ( status?: string ) => {
	switch ( status ) {
		case 'draft':
			return __( 'Draft' );
		case 'pending':
			return __( 'Pending' );
		case 'future':
			return __( 'Scheduled' );
		case 'private':
			return __( 'Private' );
		default:
			return undefined;
	}
};

/**
 * Returns a label as plain text. A menu's labels are rich text, and a page's
 * title is HTML.
 *
 * @param html The label.
 * @return Its text.
 */
const toText = ( html: string ) =>
	new window.DOMParser()
		.parseFromString( html, 'text/html' )
		.body.textContent?.trim() ?? '';

/**
 * Returns the address a link leads to, when it is one to visit. A menu often
 * has a link to `#` that only holds the ones under it.
 *
 * @param url  The link's URL, which may be relative to the site.
 * @param base The site's address.
 * @return The address, or `undefined` when there is none.
 */
function getAddress( url?: string, base?: string ) {
	if ( ! url || url.startsWith( '#' ) ) {
		return undefined;
	}
	try {
		const { href, protocol } = new URL( url, base );
		return [ 'http:', 'https:' ].includes( protocol ) ? href : undefined;
	} catch {
		return undefined;
	}
}

interface SiteBase {
	home?: string;
	show_on_front?: string;
	page_on_front?: number | string;
}

/**
 * Reads where the site's header leads, with any edits not yet saved.
 *
 * @return The places, as a tree, the site's pages and its address, and
 *         whether any of it is still loading.
 */
function useSiteTree() {
	/*
	 * Which documents the tree is read from depends on what is in them, so
	 * reading it is also what loads them. The ones it read are returned by
	 * key, each the same until it changes, and the tree is only made again
	 * when one does.
	 */
	const { isLoading, theme, templateId, menuId, pages, base, ...documents } =
		useSelect( ( select ) => {
			const core = select( coreStore );
			const { getHomePage, getTemplateId, getNavigationFallbackId } =
				unlock( core );
			const read: Record< string, DocumentRecord | undefined > = {};
			let isPending = false;
			const getDocument: GetDocument = ( postType, id ) => {
				const args = [ 'postType', postType, id ] as const;
				const record = ( core.getEditedEntityRecord( ...args ) ||
					undefined ) as DocumentRecord | undefined;
				if (
					! record &&
					! core.hasFinishedResolution( 'getEditedEntityRecord', [
						...args,
					] )
				) {
					isPending = true;
				}
				read[ `${ postType }/${ id }` ] = record;
				return record;
			};

			const stylesheet = core.getCurrentTheme()?.stylesheet as
				string | undefined;
			const homepage = getHomePage() as {
				postType?: string;
				postId?: string;
			} | null;
			const homeTemplateId = (
				homepage?.postType === 'page'
					? getTemplateId( 'page', homepage.postId )
					: homepage?.postId
			) as string | undefined;
			const sitePages = core.getEntityRecords(
				'postType',
				'page',
				PAGES_QUERY
			) as PageRecord[] | null;
			let fallbackMenuId: number | undefined;

			if ( stylesheet && homeTemplateId ) {
				getHeaderItems( {
					templateId: homeTemplateId,
					theme: stylesheet,
					pages: [],
					getDocument,
					getFallbackMenuId: () => {
						fallbackMenuId = getNavigationFallbackId();
						if (
							! fallbackMenuId &&
							! core.hasFinishedResolution(
								'getNavigationFallbackId' as any,
								[]
							)
						) {
							isPending = true;
						}
						return fallbackMenuId;
					},
				} );
			}

			return {
				...read,
				isLoading:
					isPending ||
					! stylesheet ||
					! homepage ||
					// A homepage with no template has no post type either.
					( !! homepage.postType && homeTemplateId === undefined ) ||
					! core.hasFinishedResolution( 'getEntityRecords', [
						'postType',
						'page',
						PAGES_QUERY,
					] ),
				theme: stylesheet,
				templateId: homeTemplateId,
				menuId: fallbackMenuId,
				pages: sitePages,
				base: core.getEntityRecord( 'root', '__unstableBase' ) as
					SiteBase | undefined,
			};
		}, [] );

	const documentList = Object.values( documents );
	const items = useMemo(
		() =>
			isLoading || ! theme || ! templateId
				? []
				: getHeaderItems( {
						templateId,
						theme,
						pages: pages ?? [],
						getDocument: ( postType, id ) =>
							( documents as Record< string, DocumentRecord > )[
								`${ postType }/${ id }`
							],
						getFallbackMenuId: () => menuId,
					} ),
		// `documents` is a new object each time, unlike what is in it.
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[ isLoading, theme, templateId, menuId, pages, ...documentList ]
	);

	return { isLoading, items, pages, base };
}

/**
 * A row of the tree: the homepage, or a place its header leads to.
 *
 * @param props            Component props.
 * @param props.icon       The row's icon.
 * @param props.title      What the place is called.
 * @param props.meta       A note at the row's end, such as "Homepage".
 * @param props.badge      A status badge, such as "Draft".
 * @param props.level      How deep in the tree the row is, 1 at the top.
 * @param props.position   The row's place among the ones beside it, from 1.
 * @param props.setSize    How many rows are beside it, itself included.
 * @param props.isExpanded Whether the rows under it show, or `undefined` when
 *                         there are none.
 * @param props.onToggle   Shows and hides the rows under it.
 * @param props.isCurrent  Whether the editor shows what the row opens.
 * @param props.to         The route the row opens, for a document.
 * @param props.href       The address the row opens, for any other place.
 * @param props.onSelect   Called with `to` when the row is selected.
 * @param props.action     A button at the row's end, given the props that
 *                         make it part of the tree.
 */
function TreeRow( {
	icon,
	title,
	meta,
	badge,
	level,
	position,
	setSize,
	isExpanded,
	onToggle,
	isCurrent = false,
	to,
	href,
	onSelect,
	action,
	...props
}: {
	icon: React.JSX.Element;
	title: string;
	meta?: string;
	badge?: string;
	level: number;
	position: number;
	setSize: number;
	isExpanded?: boolean;
	onToggle: () => void;
	isCurrent?: boolean;
	to?: string;
	href?: string;
	onSelect: ( to: string ) => void;
	action?: ( itemProps: Record< string, any > ) => React.ReactNode;
	'data-key': string;
} ) {
	const rowRef = useRef< HTMLTableRowElement >( null );
	const seed = useSelectedSeed( rowRef, isCurrent );
	const isExpandable = isExpanded !== undefined;
	const collapsedIcon = isRTL() ? chevronLeftSmall : chevronRightSmall;

	const content = (
		<>
			{ /*
			 * For the mouse alone: the tree's arrow keys show and hide the
			 * rows under this one, and the row says whether they show.
			 */ }
			<span
				className={ styles.expander }
				aria-hidden="true"
				onClick={ ( event ) => {
					if ( isExpandable ) {
						event.preventDefault();
						event.stopPropagation();
						onToggle();
					}
				} }
			>
				{ isExpandable && (
					<Icon
						icon={ isExpanded ? chevronDownSmall : collapsedIcon }
						size={ 24 }
					/>
				) }
			</span>
			<Icon className={ styles.icon } icon={ icon } size={ 20 } />
			<Text className={ styles.title }>{ title }</Text>
			{ meta && (
				<Text variant="body-sm" className={ styles.meta }>
					{ meta }
				</Text>
			) }
			{ badge && (
				<Badge intent="draft" className={ styles.badge }>
					{ badge }
				</Badge>
			) }
		</>
	);
	const rowProps = {
		className: clsx( styles.row, {
			[ styles[ 'is-current' ] ]: isCurrent,
		} ),
		style: { '--level': level } as React.CSSProperties,
	};

	return (
		<TreeGridRow
			{ ...props }
			ref={ rowRef }
			className={ clsx( styles.item, {
				[ styles[ 'has-action' ] ]: !! action,
			} ) }
			level={ level }
			positionInSet={ position }
			setSize={ setSize }
			isExpanded={ isExpanded }
		>
			<TreeGridCell>
				{ ( itemProps: Record< string, any > ) => (
					<ThemeProvider
						color={
							isCurrent && seed ? { background: seed } : undefined
						}
					>
						{ to && (
							<RouteLink
								{ ...itemProps }
								{ ...rowProps }
								to={ to }
								aria-current={ isCurrent ? 'page' : undefined }
								onClick={ ( event: React.MouseEvent ) => {
									// A modified click opens a new tab, and
									// this one stays.
									if (
										! event.metaKey &&
										! event.ctrlKey &&
										! event.shiftKey &&
										! event.altKey
									) {
										onSelect( to );
									}
								} }
							>
								{ content }
							</RouteLink>
						) }
						{ ! to && href && (
							<Link
								{ ...itemProps }
								{ ...rowProps }
								variant="unstyled"
								openInNewTab
								href={ href }
							>
								{ content }
							</Link>
						) }
						{ ! to && ! href && (
							// A name that only holds the places under it, or a
							// link that leads nowhere.
							<button
								{ ...itemProps }
								{ ...rowProps }
								type="button"
								aria-disabled={ ! isExpandable }
								onClick={ isExpandable ? onToggle : undefined }
							>
								{ content }
							</button>
						) }
					</ThemeProvider>
				) }
			</TreeGridCell>
			{ action && (
				<TreeGridCell className={ styles[ 'tree-action' ] }>
					{ ( itemProps: Record< string, any > ) => (
						<ThemeProvider
							color={
								isCurrent && seed
									? { background: seed }
									: undefined
							}
						>
							{ action( itemProps ) }
						</ThemeProvider>
					) }
				</TreeGridCell>
			) }
		</TreeGridRow>
	);
}

/**
 * The site as its visitors get around it: the homepage and, under it, the
 * places the menu in its header leads to, each with the ones under it.
 *
 * Selecting a page or a post opens it in the editor. Any other place, such as
 * a category or another site, opens in a new tab. The homepage's row also has
 * the settings for what the homepage shows.
 */
export function OverviewView() {
	const { pathname } = useLocation();
	const registry = useRegistry();
	const { isLoading, items, pages, base } = useSiteTree();
	/*
	 * The row just selected, highlighted straight away rather than once the
	 * route has loaded and the URL has caught up.
	 */
	const [ pendingPath, setPendingPath ] = useState< string | null >( null );
	useEffect( () => setPendingPath( null ), [ pathname ] );
	const currentPath = pendingPath ?? pathname;
	const [ isEditingHomepage, setIsEditingHomepage ] = useState( false );
	// The Reading settings need `manage_options`, which the site editor
	// alone doesn't.
	const canEditSettings = useSelect(
		( select ) =>
			!! select( coreStore ).canUser( 'update', {
				kind: 'root',
				name: 'site',
			} ),
		[]
	);
	// Like Settings › Reading, only published pages.
	const homepageOptions = useMemo(
		() =>
			( pages ?? [] )
				.filter( ( { status } ) => status === 'publish' )
				.map( ( { id, title } ) => ( {
					id,
					title:
						toText( title?.rendered ?? '' ) || __( '(no title)' ),
				} ) ),
		[ pages ]
	);
	// The whole tree shows until a part of it is put away.
	const [ collapsed, setCollapsed ] = useState< string[] >( [] );
	const toggle = ( key: string ) =>
		setCollapsed( ( keys ) =>
			keys.includes( key )
				? keys.filter( ( other ) => other !== key )
				: [ ...keys, key ]
		);

	if ( isLoading ) {
		return (
			<div className={ styles.loading }>
				<Spinner />
			</div>
		);
	}

	const frontPageId =
		base?.show_on_front === 'page' ? Number( base.page_on_front ) : 0;
	const frontPage = pages?.find( ( { id } ) => id === frontPageId );
	const linkTo = ( postType: string, id: number ) =>
		registry.select( bootStore ).getEntityLink( postType, id ) ??
		`/types/${ postType }/edit/${ id }`;

	// The tree starts at the homepage, so a link back to it isn't repeated.
	const places = items.filter(
		( { postType, postId, children } ) =>
			! frontPageId ||
			postType !== 'page' ||
			postId !== frontPageId ||
			children.length > 0
	);

	const renderItems = ( list: SiteTreeItem[], level: number ) =>
		list.map( ( item, index ) => {
			const { key, label, type, postType, postId, url, children } = item;
			const page =
				postType === 'page'
					? pages?.find( ( { id } ) => id === postId )
					: undefined;
			// A menu keeps its link to a page that was deleted.
			const isMissing = postType === 'page' && !! pages && ! page;
			const to =
				postType && postId && ! isMissing
					? linkTo( postType, postId )
					: undefined;
			const isExpanded = ! collapsed.includes( key );
			return (
				<Fragment key={ key }>
					<TreeRow
						data-key={ key }
						icon={
							ICONS[ type ] ??
							( postType ? pageIcon : customLink )
						}
						title={
							toText( label ) ||
							toText( page?.title?.rendered ?? '' ) ||
							url ||
							__( '(no title)' )
						}
						badge={
							isMissing
								? __( 'Not found' )
								: getStatusLabel( page?.status )
						}
						level={ level }
						position={ index + 1 }
						setSize={ list.length }
						isExpanded={ children.length ? isExpanded : undefined }
						onToggle={ () => toggle( key ) }
						isCurrent={ !! to && currentPath === to }
						to={ to }
						href={
							isMissing
								? undefined
								: getAddress( url, base?.home )
						}
						onSelect={ setPendingPath }
					/>
					{ isExpanded && renderItems( children, level + 1 ) }
				</Fragment>
			);
		} );

	const isHomeExpanded = ! collapsed.includes( HOME_KEY );
	const homeTo = frontPage ? linkTo( 'page', frontPage.id ) : '/';
	const toggleRow = ( row: HTMLElement ) => {
		if ( row.dataset.key ) {
			toggle( row.dataset.key );
		}
	};

	return (
		<div className={ styles.view }>
			{ places.length > 0 && (
				<Text
					variant="body-sm"
					className={ styles.intro }
					render={ <p /> }
				>
					{ __(
						'The pages visitors reach from your site’s header.'
					) }
				</Text>
			) }
			<TreeGrid
				className={ styles.tree }
				aria-label={ __( 'Site overview' ) }
				applicationAriaLabel={ __( 'Site overview' ) }
				onExpandRow={ toggleRow }
				onCollapseRow={ toggleRow }
			>
				<TreeRow
					data-key={ HOME_KEY }
					icon={ home }
					title={
						toText( frontPage?.title?.rendered ?? '' ) ||
						__( 'Homepage' )
					}
					meta={ frontPage ? __( 'Homepage' ) : undefined }
					level={ 1 }
					position={ 1 }
					setSize={ 1 }
					isExpanded={ places.length ? isHomeExpanded : undefined }
					onToggle={ () => toggle( HOME_KEY ) }
					isCurrent={ currentPath === '/' || currentPath === homeTo }
					to={ homeTo }
					onSelect={ setPendingPath }
					action={
						canEditSettings
							? ( itemProps ) => (
									<IconButton
										{ ...itemProps }
										icon={ cog }
										size="small"
										variant="minimal"
										tone="neutral"
										label={ __( 'Homepage settings' ) }
										aria-haspopup="dialog"
										aria-expanded={ isEditingHomepage }
										onClick={ () =>
											setIsEditingHomepage( true )
										}
									/>
								)
							: undefined
					}
				/>
				{ isHomeExpanded && renderItems( places, 2 ) }
			</TreeGrid>
			{ ! places.length && (
				<EmptyState.Root>
					<EmptyState.Icon icon={ sites } />
					<EmptyState.Title>
						{ __( 'No pages in the header' ) }
					</EmptyState.Title>
					<EmptyState.Description>
						{ __(
							'Add pages to the Navigation block in your site’s header to see how visitors get around your site.'
						) }
					</EmptyState.Description>
				</EmptyState.Root>
			) }
			{ canEditSettings && (
				<HomepageSettings
					open={ isEditingHomepage }
					onClose={ () => setIsEditingHomepage( false ) }
					pages={ homepageOptions }
				/>
			) }
		</div>
	);
}
