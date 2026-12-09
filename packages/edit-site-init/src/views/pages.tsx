import { useDispatch, useSelect, useRegistry } from '@wordpress/data';
import { useEffect, useState } from '@wordpress/element';
import { store as coreStore } from '@wordpress/core-data';
import { decodeEntities } from '@wordpress/html-entities';
import { __, sprintf } from '@wordpress/i18n';
import { moreVertical } from '@wordpress/icons';
import { privateApis as editorPrivateApis } from '@wordpress/editor';
import { useNavigate, privateApis as routePrivateApis } from '@wordpress/route';
import { unlock } from '@wordpress/routes-lock-unlock';
import { store as bootStore } from '@wordpress/boot';
import {
	// The rail's views are built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	AlertDialog,
	// eslint-disable-next-line @wordpress/use-recommended-components
	Button,
	// eslint-disable-next-line @wordpress/use-recommended-components
	IconButton,
	// eslint-disable-next-line @wordpress/use-recommended-components
	SearchInput,
	Spinner,
	Text,
} from '@wordpress/ui';
import styles from './list.module.scss';
import { HomepageSettings } from './homepage-settings';
import { Manage, POST_LIST_MODULE, loadManageDrawer } from './manage';
import { Row, normalize, useUnsavedIds } from './row';
import { AddButton } from './add';

const { useLocation } = unlock( routePrivateApis );
const { PostActionsMenu } = unlock( editorPrivateApis );

const REMOVING_ACTIONS = [
	'move-to-trash',
	'permanently-delete',
	'delete-post',
];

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

const titleOf = ( record: PageRecord ) =>
	decodeEntities( record.title?.rendered ?? '' ) || __( '(no title)' );

// The page open at a page's edit route, from its path.
const pageIdFrom = ( path: string ) => {
	const match = /^\/types\/page\/edit\/(\d+)$/.exec( path );
	return match ? Number( match[ 1 ] ) : null;
};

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

/**
 * The site's pages, as a tree by parent. Selecting a page opens it in the
 * editor.
 *
 * The homepage always has a row, first. When it shows the latest posts there
 * is no page for it, so its row opens the homepage as the site draws it.
 */
export function PagesView() {
	const unsavedIds = useUnsavedIds( 'page' );
	const { pathname } = useLocation();
	const registry = useRegistry();
	const navigate = useNavigate();
	const [ isManaging, setIsManaging ] = useState( false );
	const [ isEditingHomepage, setIsEditingHomepage ] = useState( false );
	// The page whose unsaved changes are waiting to be discarded.
	const [ discarding, setDiscarding ] = useState<
		{ id: number; title: string } | undefined
	>();
	const [ search, setSearch ] = useState( '' );
	/*
	 * The row just selected, highlighted straight away rather than once the
	 * route has loaded and the URL has caught up.
	 */
	const [ pendingPath, setPendingPath ] = useState< string | null >( null );
	useEffect( () => setPendingPath( null ), [ pathname ] );
	const currentPath = pendingPath ?? pathname;
	const [ isAddingPage, setIsAddingPage ] = useState( false );
	const { saveEntityRecord, editEntityRecord } = useDispatch( coreStore );

	/*
	 * Discards a page's unsaved changes by setting each edited field back to
	 * its saved value, which core-data treats as no edit at all. It stays out
	 * of the undo history, so undoing can't bring the changes back.
	 */
	const discardChanges = ( id: number ) => {
		const core = registry.select( coreStore );
		const edits = core.getEntityRecordEdits( 'postType', 'page', id );
		const saved = core.getRawEntityRecord( 'postType', 'page', id ) as
			Record< string, unknown > | undefined;
		if ( ! edits || ! saved ) {
			return;
		}
		editEntityRecord(
			'postType',
			'page',
			id,
			Object.fromEntries(
				Object.keys( edits ).map( ( key ) => [ key, saved[ key ] ] )
			),
			{ undoIgnore: true }
		);
	};

	/*
	 * A page just added and not yet saved. It's an auto-draft, which the list
	 * leaves out, so it gets a row of its own while it's open, titled as it's
	 * being edited. Once saved it's in the list like any other page.
	 */
	const openPageId = pageIdFrom( currentPath );
	const newPage = useSelect(
		( select ) => {
			if ( ! openPageId ) {
				return null;
			}
			const record = select( coreStore ).getEditedEntityRecord(
				'postType',
				'page',
				openPageId
			) as { status?: string; title?: unknown } | undefined;
			if ( record?.status !== 'auto-draft' ) {
				return null;
			}
			const title =
				typeof record.title === 'string'
					? record.title
					: ( record.title as { raw?: string } | undefined )?.raw;
			return {
				id: openPageId,
				title: decodeEntities( title ?? '' ) || __( '(no title)' ),
			};
		},
		[ openPageId ]
	);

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

	/*
	 * Creates the new page here rather than through the new-page route, so
	 * it opens at its own edit route: its row is highlighted, and reloading
	 * keeps the page rather than starting another.
	 */
	const addPage = async () => {
		if ( isAddingPage ) {
			return;
		}
		setIsAddingPage( true );
		try {
			const page = ( await saveEntityRecord(
				'postType',
				'page',
				{ title: 'Auto Draft', content: '', status: 'auto-draft' },
				{ throwOnError: true }
			) ) as { id: number };
			const to = linkTo( page.id );
			setPendingPath( to );
			navigate( { to } );
		} catch {
			// The new-page route makes the page instead, and reports a failure.
			navigate( { to: '/types/page/new' } );
		} finally {
			setIsAddingPage( false );
		}
	};

	if ( ! hasResolved || ! base ) {
		return (
			<div className={ styles.loading }>
				<Spinner />
			</div>
		);
	}

	const rows = toRows( records ?? [] );

	/*
	 * Acting on a page from its row leaves the editor showing another page,
	 * unless it's the one removed: then the homepage opens. A copy opens, so
	 * it can be reached.
	 */
	const onActionPerformed = ( actionId: string, items: { id: number }[] ) => {
		if ( REMOVING_ACTIONS.includes( actionId ) ) {
			// The front page is open at the home route too.
			const isOpen = ( id: number ) =>
				id === openPageId || ( isOnHome && id === frontPageId );
			if ( items.some( ( { id } ) => isOpen( id ) ) ) {
				navigate( { to: '/' } );
			}
			return;
		}
		if ( actionId === 'duplicate-post' && items[ 0 ] ) {
			const to = linkTo( items[ 0 ].id );
			setPendingPath( to );
			navigate( { to } );
		}
	};

	/*
	 * A row's menu, with the page's actions. The homepage's row also has its
	 * settings. Reaching for the button loads the page's actions, so the menu
	 * opens with them.
	 */
	const rowActions = ( id?: number, isHomepage = false ) => {
		const isUnsaved = !! id && unsavedIds.has( String( id ) );
		const prefetch = () => {
			if ( ! id ) {
				return;
			}
			const core = registry.resolveSelect( coreStore );
			core.getEntityRecord( 'postType', 'page', id );
			( unlock( core ) as any ).getEntityRecordPermissions(
				'postType',
				'page',
				id
			);
		};
		const hasHomepageSettings = isHomepage && canEditSettings;
		if ( ! id && ! hasHomepageSettings ) {
			return undefined;
		}
		return (
			<PostActionsMenu
				postType="page"
				postId={ id }
				onActionPerformed={ onActionPerformed }
				trigger={
					<IconButton
						icon={ moreVertical }
						size="small"
						variant="minimal"
						tone="neutral"
						label={ __( 'Actions' ) }
						onPointerEnter={ prefetch }
						onFocus={ prefetch }
					/>
				}
				extraItems={ [
					...( hasHomepageSettings
						? [
								{
									label: __( 'Homepage settings…' ),
									onClick: () => setIsEditingHomepage( true ),
								},
							]
						: [] ),
					// Only a page with unsaved changes has any to discard.
					...( isUnsaved
						? [
								{
									label: __( 'Discard changes…' ),
									onClick: () => {
										const record = rows.find(
											( row ) => row.record.id === id
										)?.record;
										setDiscarding( {
											id,
											title: record
												? titleOf( record )
												: __( '(no title)' ),
										} );
									},
								},
							]
						: [] ),
				] }
			/>
		);
	};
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
	const showNewPage =
		!! newPage &&
		! rows.some( ( { record } ) => record.id === newPage.id ) &&
		matches( newPage.title );
	const hasResults =
		showHomepageRow || showFrontRow || showNewPage || otherRows.length > 0;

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
						title={ __( 'Homepage' ) }
						meta={ showsPage ? undefined : __( 'Latest posts' ) }
						isCurrent={ isOnHome }
						to="/"
						onSelect={ setPendingPath }
						action={ rowActions( undefined, true ) }
					/>
				) }
				{ frontRow && showFrontRow && (
					<Row
						title={ titleOf( frontRow.record ) }
						isUnsaved={ unsavedIds.has(
							String( frontRow.record.id )
						) }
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
						action={ rowActions( frontRow.record.id, true ) }
					/>
				) }
				{ showNewPage && newPage && (
					<Row
						key={ `new-${ newPage.id }` }
						isUnsaved={ unsavedIds.has( String( newPage.id ) ) }
						title={ newPage.title }
						badge={ __( 'Draft' ) }
						isCurrent
						to={ linkTo( newPage.id ) }
						onSelect={ setPendingPath }
						action={ rowActions( newPage.id ) }
					/>
				) }
				{ otherRows.map( ( { record, level } ) => {
					const to = linkTo( record.id );
					return (
						<Row
							key={ record.id }
							isUnsaved={ unsavedIds.has( String( record.id ) ) }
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
							action={ rowActions( record.id ) }
						/>
					);
				} ) }
			</ul>
			<div className={ styles.footer }>
				<AddButton
					postType="page"
					label={ __( 'Add page' ) }
					onClick={ addPage }
				/>
				<Button
					variant="outline"
					size="compact"
					className={ styles.manage }
					aria-haspopup="dialog"
					// Load the drawer ahead of the click.
					onPointerEnter={ () =>
						loadManageDrawer( POST_LIST_MODULE )
					}
					onFocus={ () => loadManageDrawer( POST_LIST_MODULE ) }
					onClick={ () => setIsManaging( true ) }
				>
					{ __( 'Manage pages' ) }
				</Button>
			</div>
			<Manage
				module={ POST_LIST_MODULE }
				postType="page"
				open={ isManaging }
				onClose={ () => setIsManaging( false ) }
			/>
			<AlertDialog.Root
				open={ !! discarding }
				onOpenChange={ ( open ) =>
					! open && setDiscarding( undefined )
				}
				onConfirm={ () => {
					if ( discarding ) {
						discardChanges( discarding.id );
					}
					setDiscarding( undefined );
				} }
			>
				<AlertDialog.Popup
					intent="irreversible"
					title={ sprintf(
						/* translators: %s: The page's title. */
						__( 'Discard unsaved changes to “%s”?' ),
						discarding?.title ?? ''
					) }
					description={ __(
						'The page goes back to how it was last saved. This can’t be undone.'
					) }
					confirmButtonText={ __( 'Discard' ) }
				/>
			</AlertDialog.Root>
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
