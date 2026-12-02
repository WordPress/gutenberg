import type { ComponentType } from 'react';
import clsx from 'clsx';
import { useSelect, useRegistry } from '@wordpress/data';
import {
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from '@wordpress/element';
import { store as coreStore } from '@wordpress/core-data';
import { decodeEntities } from '@wordpress/html-entities';
import { __ } from '@wordpress/i18n';
import { cog, home, page as pageIcon } from '@wordpress/icons';
import {
	Link,
	useNavigate,
	privateApis as routePrivateApis,
} from '@wordpress/route';
import { unlock } from '@wordpress/routes-lock-unlock';
import { store as bootStore } from '@wordpress/boot';
import { ThemeProvider } from '@wordpress/theme';
import {
	Badge,
	// The rail's views are built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	Button,
	Icon,
	// eslint-disable-next-line @wordpress/use-recommended-components
	IconButton,
	// eslint-disable-next-line @wordpress/use-recommended-components
	SearchInput,
	Spinner,
	Text,
} from '@wordpress/ui';
import styles from './pages.module.scss';
import { HomepageSettings } from './homepage-settings';

const { useLocation } = unlock( routePrivateApis );

/*
 * The list route's content module, which carries the management drawer.
 * Held in a variable so the bundler leaves the import to the page's import
 * map, the way boot loads route modules.
 */
const POST_LIST_MODULE = 'wp/routes/post-list/content';

interface ManageDrawerProps {
	postType: string;
	open: boolean;
	onOpenChange: ( open: boolean ) => void;
	onAddItem?: () => void;
}

let manageDrawerPromise: Promise< ComponentType< ManageDrawerProps > > | null =
	null;
function loadManageDrawer() {
	manageDrawerPromise ??= import(
		/* webpackIgnore: true */ POST_LIST_MODULE
	).then( ( module ) => module.stage.ManageDrawer );
	return manageDrawerPromise;
}

/**
 * Pages management: the list for acting on many pages at once, in a drawer
 * over the editor. It loads the first time it's asked for.
 *
 * @param props         Component props.
 * @param props.open    Whether the drawer is open.
 * @param props.onClose Closes the drawer.
 */
function ManagePages( {
	open,
	onClose,
}: {
	open: boolean;
	onClose: () => void;
} ) {
	const navigate = useNavigate();
	const [ ManageDrawer, setManageDrawer ] =
		useState< ComponentType< ManageDrawerProps > | null >( null );
	useEffect( () => {
		if ( open && ! ManageDrawer ) {
			loadManageDrawer().then( ( component ) =>
				setManageDrawer( () => component )
			);
		}
	}, [ open, ManageDrawer ] );
	if ( ! ManageDrawer ) {
		return null;
	}
	return (
		<ManageDrawer
			postType="page"
			open={ open }
			onOpenChange={ ( isOpen ) => ! isOpen && onClose() }
			onAddItem={ () => navigate( { to: '/types/page/new' } ) }
		/>
	);
}

interface PageRecord {
	id: number;
	title?: { rendered?: string };
	parent?: number;
	status?: string;
	menu_order?: number;
}

interface SiteBase {
	show_on_front?: string;
	page_on_front?: number | string;
	page_for_posts?: number | string;
}

const PAGES_QUERY = {
	per_page: -1,
	status: [ 'publish', 'future', 'draft', 'pending', 'private' ],
	orderby: 'menu_order',
	order: 'asc',
	_fields: 'id,title,parent,status,menu_order',
};

// A page id from site settings, where 0 means none.
const toPageId = ( value: unknown ) => {
	const id = Number( value );
	return Number.isInteger( id ) && id > 0 ? id : null;
};

// Folds case and accents, so "cafe" finds "Café".
const normalize = ( text: string ) =>
	text
		.normalize( 'NFD' )
		.replace( /\p{Diacritic}/gu, '' )
		.toLocaleLowerCase();

const titleOf = ( record: PageRecord ) =>
	decodeEntities( record.title?.rendered ?? '' ) || __( '(no title)' );

/**
 * Orders pages as a tree: each page, then its children, indented. A page
 * whose parent isn't in the list sits at the top level.
 *
 * @param records The pages.
 * @return Each page with its depth, 1 at the top level.
 */
function toRows( records: PageRecord[] ) {
	const ids = new Set( records.map( ( { id } ) => id ) );
	const children = new Map< number, PageRecord[] >();
	records.forEach( ( record ) => {
		const parent =
			record.parent && ids.has( record.parent ) ? record.parent : 0;
		children.set( parent, [ ...( children.get( parent ) ?? [] ), record ] );
	} );
	const byOrder = ( a: PageRecord, b: PageRecord ) =>
		( a.menu_order ?? 0 ) - ( b.menu_order ?? 0 ) ||
		titleOf( a ).localeCompare( titleOf( b ) );

	const rows: { record: PageRecord; level: number }[] = [];
	const visited = new Set< number >();
	const walk = ( parent: number, level: number ) => {
		( children.get( parent ) ?? [] )
			.sort( byOrder )
			.forEach( ( record ) => {
				// Guards against a loop in the parents.
				if ( visited.has( record.id ) ) {
					return;
				}
				visited.add( record.id );
				rows.push( { record, level } );
				walk( record.id, level + 1 );
			} );
	};
	walk( 0, 1 );
	return rows;
}

/*
 * The selected row's fill. The row becomes a surface of its own, seeded with
 * the strong neutral fill's value where the list is, so the text, badges and
 * controls in it take colours that work on that fill. The stylesheet exposes
 * the token's value as this property.
 */
const SELECTED_SEED = '--selected-seed';

// `ThemeProvider` seeds must be opaque sRGB colours, as tokens resolve to.
const isSeed = ( value: string ) =>
	/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test( value ) ||
	/^rgb\(\s*\d/i.test( value );

function Row( {
	icon,
	title,
	meta,
	badge,
	level = 1,
	isCurrent,
	to,
	onSelect,
	action,
}: {
	icon: React.JSX.Element;
	title: string;
	meta?: string;
	badge?: string;
	level?: number;
	isCurrent: boolean;
	to: string;
	onSelect: ( to: string ) => void;
	/**
	 * A control for the row, such as a settings button. A button can't sit
	 * inside the link, so it's laid over the row's end, and the row still
	 * spans the list.
	 */
	action?: React.ReactNode;
} ) {
	const itemRef = useRef< HTMLLIElement >( null );
	const [ seed, setSeed ] = useState< string | null >( null );
	// Read where the row sits, outside its own surface.
	useLayoutEffect( () => {
		if ( ! isCurrent || ! itemRef.current ) {
			return;
		}
		const value = getComputedStyle( itemRef.current )
			.getPropertyValue( SELECTED_SEED )
			.trim();
		if ( isSeed( value ) && value !== seed ) {
			setSeed( value );
		}
	}, [ isCurrent, seed ] );

	return (
		<li
			ref={ itemRef }
			className={ clsx( styles.item, {
				[ styles[ 'has-action' ] ]: !! action,
				[ styles[ 'is-current' ] ]: isCurrent,
			} ) }
		>
			{ /*
			 * Every row has a provider, so selecting one changes only its
			 * seed and never remounts the link, which would lose focus.
			 * Without a seed it inherits the list's theme.
			 */ }
			<ThemeProvider
				color={ isCurrent && seed ? { background: seed } : undefined }
			>
				{ /*
				 * A link, so the route preloads its data while the pointer
				 * rests on the row, and the page can open in a new tab.
				 */ }
				<Link
					to={ to }
					className={ clsx( styles.row, {
						[ styles[ 'is-current' ] ]: isCurrent,
					} ) }
					style={ { '--level': level } as React.CSSProperties }
					aria-current={ isCurrent ? 'page' : undefined }
					onClick={ ( event: React.MouseEvent ) => {
						// A modified click opens a new tab, and this one stays.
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
				</Link>
				{ action && <div className={ styles.action }>{ action }</div> }
			</ThemeProvider>
		</li>
	);
}

/**
 * The site's pages, as a tree by parent. Selecting a page opens it in the
 * editor.
 *
 * The homepage always has a row, first. When it shows the latest posts there
 * is no page for it, so its row opens the homepage as the site draws it.
 */
export function PagesView() {
	const { pathname } = useLocation();
	const registry = useRegistry();
	const [ isManaging, setIsManaging ] = useState( false );
	const [ isEditingHomepage, setIsEditingHomepage ] = useState( false );
	const [ search, setSearch ] = useState( '' );
	/*
	 * The row just selected, highlighted straight away rather than once the
	 * route has loaded and the URL has caught up.
	 */
	const [ pendingPath, setPendingPath ] = useState< string | null >( null );
	useEffect( () => setPendingPath( null ), [ pathname ] );
	const currentPath = pendingPath ?? pathname;

	const { records, hasResolved, base, canEditSettings } = useSelect(
		( select ) => {
			const {
				getEntityRecords,
				hasFinishedResolution,
				getEntityRecord,
				canUser,
			} = select( coreStore );
			return {
				// The Reading settings need `manage_options`, which the site
				// editor alone doesn't.
				canEditSettings: !! canUser( 'update', {
					kind: 'root',
					name: 'site',
				} ),
				records: getEntityRecords( 'postType', 'page', PAGES_QUERY ) as
					PageRecord[] | null,
				hasResolved: hasFinishedResolution( 'getEntityRecords', [
					'postType',
					'page',
					PAGES_QUERY,
				] ),
				base: getEntityRecord( 'root', '__unstableBase' ) as
					SiteBase | undefined,
			};
		},
		[]
	);

	const showsPage = base?.show_on_front === 'page';
	const frontPageId = showsPage ? toPageId( base?.page_on_front ) : null;
	const postsPageId = showsPage ? toPageId( base?.page_for_posts ) : null;
	const isOnHome = currentPath === '/';

	const linkTo = ( id: number ) =>
		registry.select( bootStore ).getEntityLink( 'page', id ) ??
		`/types/page/edit/${ id }`;

	if ( ! hasResolved || ! base ) {
		return (
			<div className={ styles.loading }>
				<Spinner />
			</div>
		);
	}

	const rows = toRows( records ?? [] );

	const homepageAction = canEditSettings ? (
		<IconButton
			icon={ cog }
			size="small"
			variant="minimal"
			tone="neutral"
			label={ __( 'Homepage settings' ) }
			aria-haspopup="dialog"
			aria-expanded={ isEditingHomepage }
			onClick={ () => setIsEditingHomepage( true ) }
		/>
	) : undefined;
	// The front page comes first, like the homepage row it stands in for.
	const frontRow = rows.find( ( { record } ) => record.id === frontPageId );

	/*
	 * Searching matches titles, and the homepage by name too. Matches are
	 * listed flat, since a match's parent may not match.
	 */
	const query = normalize( search.trim() );
	const isSearching = query !== '';
	const matches = ( ...texts: string[] ) =>
		! isSearching ||
		texts.some( ( text ) => normalize( text ).includes( query ) );
	const showHomepageRow =
		! frontRow &&
		matches(
			__( 'Homepage' ),
			...( showsPage ? [] : [ __( 'Latest posts' ) ] )
		);
	const showFrontRow =
		!! frontRow && matches( titleOf( frontRow.record ), __( 'Homepage' ) );
	const otherRows = rows
		.filter( ( row ) => row !== frontRow )
		.filter( ( { record } ) => matches( titleOf( record ) ) )
		.map( ( row ) => ( isSearching ? { ...row, level: 1 } : row ) );
	const hasResults = showHomepageRow || showFrontRow || otherRows.length > 0;

	return (
		<div className={ styles.view }>
			<div className={ styles.search }>
				<SearchInput
					size="compact"
					aria-label={ __( 'Search pages' ) }
					placeholder={ __( 'Search pages' ) }
					value={ search }
					onValueChange={ ( value ) => setSearch( value ) }
				/>
			</div>
			{ /* Announces when nothing matches, as the list empties. */ }
			<div role="status" className={ styles.status }>
				{ ! hasResults && (
					<Text variant="body-sm">{ __( 'No pages found.' ) }</Text>
				) }
			</div>
			<ul className={ styles.list } aria-label={ __( 'Pages' ) }>
				{ showHomepageRow && (
					// There's no page to list for the homepage: it shows the
					// latest posts, or its page isn't one that can be listed. The
					// row opens it as the home route draws it.
					<Row
						icon={ home }
						title={ __( 'Homepage' ) }
						meta={ showsPage ? undefined : __( 'Latest posts' ) }
						isCurrent={ isOnHome }
						to="/"
						onSelect={ setPendingPath }
						action={ homepageAction }
					/>
				) }
				{ frontRow && showFrontRow && (
					<Row
						icon={ home }
						title={ titleOf( frontRow.record ) }
						meta={ __( 'Homepage' ) }
						badge={
							frontRow.record.status === 'draft'
								? __( 'Draft' )
								: undefined
						}
						isCurrent={
							isOnHome ||
							currentPath === linkTo( frontRow.record.id )
						}
						to={ linkTo( frontRow.record.id ) }
						onSelect={ setPendingPath }
						action={ homepageAction }
					/>
				) }
				{ otherRows.map( ( { record, level } ) => {
					const to = linkTo( record.id );
					return (
						<Row
							key={ record.id }
							icon={ pageIcon }
							title={ titleOf( record ) }
							meta={
								record.id === postsPageId
									? __( 'Posts page' )
									: undefined
							}
							badge={
								record.status === 'draft'
									? __( 'Draft' )
									: undefined
							}
							level={ level }
							isCurrent={ currentPath === to }
							to={ to }
							onSelect={ setPendingPath }
						/>
					);
				} ) }
			</ul>
			<div className={ styles.footer }>
				<Button
					variant="outline"
					size="compact"
					className={ styles.manage }
					aria-haspopup="dialog"
					onClick={ () => setIsManaging( true ) }
				>
					{ __( 'Manage pages' ) }
				</Button>
			</div>
			<ManagePages
				open={ isManaging }
				onClose={ () => setIsManaging( false ) }
			/>
			{ canEditSettings && (
				<HomepageSettings
					open={ isEditingHomepage }
					onClose={ () => setIsEditingHomepage( false ) }
					// Like Settings › Reading, only published pages.
					pages={ rows
						.filter( ( { record } ) => record.status === 'publish' )
						.map( ( { record } ) => ( {
							id: record.id,
							title: titleOf( record ),
						} ) ) }
				/>
			) }
		</div>
	);
}
