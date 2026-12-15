import clsx from 'clsx';
import type { MouseEvent, ReactNode } from 'react';
import { Button as WCButton, SearchControl } from '@wordpress/components';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components -- Intentional early adoption of the new Menu, like the editor's post actions, pending WordPress/gutenberg#76135.
	Menu,
	Spinner,
} from '@wordpress/ui';
import { useSelect } from '@wordpress/data';
import { useState } from '@wordpress/element';
import { store as coreStore } from '@wordpress/core-data';
import { decodeEntities } from '@wordpress/html-entities';
import { __ } from '@wordpress/i18n';
import { moreVertical, plus } from '@wordpress/icons';
import { privateApis as editorPrivateApis } from '@wordpress/editor';
import { privateApis as routerPrivateApis } from '@wordpress/router';
import AddNewPostModal from '../add-new-post';
import { HomepageSettings } from './homepage-settings';
import { unlock } from '../../lock-unlock';

const { PostActions, SitePanelHeader } = unlock( editorPrivateApis );
const { useHistory, useLink, useLocation } = unlock( routerPrivateApis );

const REMOVING_ACTIONS = [
	'move-to-trash',
	'permanently-delete',
	'delete-post',
];

// Above this many rows, the list can be searched.
const SEARCH_THRESHOLD = 10;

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

/**
 * Where a row sits in the tree: whether it's its parent's last child, and,
 * for each ancestor's line to the left of its own, whether that line carries
 * on below it.
 */
interface RowGuides {
	columns: boolean[];
	isLast: boolean;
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

// Folds case and accents, so "cafe" finds "Café".
const normalize = ( text: string ) =>
	text
		.normalize( 'NFD' )
		.replace( /\p{Diacritic}/gu, '' )
		.toLocaleLowerCase();

const linkTo = ( id: number ) => `/page/${ id }?canvas=edit`;

/**
 * Orders pages as a tree: each page, then its children. A page whose parent
 * isn't in the list sits at the top level.
 *
 * @param records The pages.
 * @return Each page with its depth, 1 at the top level, and the lines that
 *         show where it sits in the tree.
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

	const rows: {
		record: PageRecord;
		level: number;
		guides?: RowGuides;
	}[] = [];
	const visited = new Set< number >();
	const walk = ( parent: number, level: number, columns: boolean[] ) => {
		const siblings = ( children.get( parent ) ?? [] )
			.sort( byOrder )
			// Guards against a loop in the parents.
			.filter( ( record ) => ! visited.has( record.id ) );
		siblings.forEach( ( record ) => visited.add( record.id ) );
		siblings.forEach( ( record, index ) => {
			const isLast = index === siblings.length - 1;
			rows.push( { record, level, guides: { columns, isLast } } );
			walk(
				record.id,
				level + 1,
				level > 1 ? [ ...columns, ! isLast ] : columns
			);
		} );
	};
	walk( 0, 1, [] );
	return rows;
}

/**
 * The lines that show a row's place in the tree: its ancestors' lines that
 * carry on past it, and a rounded elbow from its parent's line into the row.
 *
 * @param props        Component props.
 * @param props.level  How deep the row is, 2 or more.
 * @param props.guides Where the row sits.
 */
function RowGuideLines( {
	level,
	guides,
}: {
	level: number;
	guides: RowGuides;
} ) {
	const column = ( index: number ) =>
		( { '--guide-column': index } ) as React.CSSProperties;
	return (
		<span className="edit-site-site-panel-pages__guides" aria-hidden>
			{ guides.columns.map(
				( carriesOn, index ) =>
					carriesOn && (
						<span
							key={ index }
							className="edit-site-site-panel-pages__guide-line"
							style={ column( index ) }
						/>
					)
			) }
			<span
				className="edit-site-site-panel-pages__guide-elbow"
				style={ column( level - 2 ) }
			/>
			{ ! guides.isLast && (
				<span
					className="edit-site-site-panel-pages__guide-line"
					style={ column( level - 2 ) }
				/>
			) }
		</span>
	);
}

/**
 * A row, which opens its page in the editor.
 *
 * @param props           Component props.
 * @param props.title     The page's title.
 * @param props.meta      A note at the row's end, such as "Homepage".
 * @param props.isDraft   Whether the page is a draft.
 * @param props.level     How deep in the tree the row is, 1 at the top.
 * @param props.guides    The lines that join the row to its parent.
 * @param props.isCurrent Whether the editor shows the page.
 * @param props.to        The route the row opens.
 * @param props.action    A control laid over the row's end.
 */
function Row( {
	title,
	meta,
	isDraft = false,
	level = 1,
	guides,
	isCurrent,
	to,
	action,
}: {
	title: string;
	meta?: string;
	isDraft?: boolean;
	level?: number;
	guides?: RowGuides;
	isCurrent: boolean;
	to: string;
	action?: ReactNode;
} ) {
	const { href, onClick } = useLink( to );
	return (
		<li
			className={ clsx( 'edit-site-site-panel-pages__item', {
				'has-action': !! action,
			} ) }
		>
			<a
				href={ href }
				className={ clsx( 'edit-site-site-panel-pages__row', {
					'is-current': isCurrent,
				} ) }
				style={ { '--level': level } as React.CSSProperties }
				aria-current={ isCurrent ? 'page' : undefined }
				onClick={ ( event: MouseEvent< HTMLAnchorElement > ) => {
					// A modified click opens a new tab, and this one stays.
					if (
						event.metaKey ||
						event.ctrlKey ||
						event.shiftKey ||
						event.altKey
					) {
						return;
					}
					onClick( event );
				} }
			>
				{ guides && level > 1 && (
					<RowGuideLines level={ level } guides={ guides } />
				) }
				<span className="edit-site-site-panel-pages__title">
					{ title }
				</span>
				{ meta && (
					<span className="edit-site-site-panel-pages__meta">
						{ meta }
					</span>
				) }
				{ isDraft && (
					<span className="edit-site-site-panel-pages__draft">
						{ __( 'Draft' ) }
					</span>
				) }
			</a>
			{ action && (
				<div className="edit-site-site-panel-pages__action">
					{ action }
				</div>
			) }
		</li>
	);
}

/**
 * The site's pages, as a tree by parent. Selecting a page opens it in the
 * editor. The homepage always has a row, first.
 */
export default function PagesView() {
	const history = useHistory();
	const location = useLocation();
	const [ search, setSearch ] = useState( '' );
	const [ isAddingPage, setIsAddingPage ] = useState( false );
	const [ isEditingHomepage, setIsEditingHomepage ] = useState( false );

	const openPageId =
		location.name === 'page-item'
			? toPageId( location.params?.postId )
			: null;
	const isOnHome = location.name === 'home';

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

	if ( ! hasResolved || ! base ) {
		return (
			<>
				<SitePanelHeader title={ __( 'Pages' ) } />
				<div className="edit-site-site-panel-pages__loading">
					<Spinner />
				</div>
			</>
		);
	}

	const showsPage = base.show_on_front === 'page';
	const frontPageId = showsPage ? toPageId( base.page_on_front ) : null;
	const postsPageId = showsPage ? toPageId( base.page_for_posts ) : null;
	const rows = toRows( records ?? [] );

	/*
	 * Acting on a page from its row leaves the editor showing another page,
	 * unless it's the one removed: then the homepage opens. A copy opens, so
	 * it can be reached.
	 */
	const onActionPerformed = ( actionId: string, items: { id: number }[] ) => {
		if ( REMOVING_ACTIONS.includes( actionId ) ) {
			const isOpen = ( id: number ) =>
				id === openPageId || ( isOnHome && id === frontPageId );
			if ( items.some( ( { id } ) => isOpen( id ) ) ) {
				history.navigate( '/?canvas=edit' );
			}
			return;
		}
		if ( actionId === 'duplicate-post' && items[ 0 ] ) {
			history.navigate( linkTo( items[ 0 ].id ) );
		}
	};

	const homepageSettingsItem = {
		label: __( 'Homepage settings…' ),
		onClick: () => setIsEditingHomepage( true ),
	};

	/*
	 * A row's menu, with the page's actions. The homepage's row also has its
	 * settings, for anyone who can change them.
	 */
	const rowActions = ( id: number, isHomepage = false ) => (
		<PostActions
			postType="page"
			postId={ id }
			onActionPerformed={ onActionPerformed }
			extraItems={
				isHomepage && canEditSettings ? [ homepageSettingsItem ] : []
			}
		/>
	);

	// The homepage's row when it isn't a page has only its settings.
	const homepageActions = canEditSettings ? (
		<Menu.Root>
			<Menu.Trigger
				render={
					<WCButton
						size="small"
						icon={ moreVertical }
						label={ __( 'Actions' ) }
					/>
				}
			/>
			<Menu.Popup
				positioner={ <Menu.Positioner side="bottom" align="end" /> }
			>
				<Menu.Item
					onClick={ homepageSettingsItem.onClick }
					aria-haspopup="dialog"
				>
					<Menu.ItemLabel>
						{ homepageSettingsItem.label }
					</Menu.ItemLabel>
				</Menu.Item>
			</Menu.Popup>
		</Menu.Root>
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
		.map( ( row ) =>
			isSearching ? { ...row, level: 1, guides: undefined } : row
		);
	const hasResults = showHomepageRow || showFrontRow || otherRows.length > 0;
	// Every page, and the homepage's row when it isn't one.
	const canSearch =
		rows.length + ( frontRow ? 0 : 1 ) > SEARCH_THRESHOLD || isSearching;

	return (
		<div className="edit-site-site-panel-pages">
			<SitePanelHeader title={ __( 'Pages' ) }>
				<WCButton
					size="compact"
					icon={ plus }
					label={ __( 'Add page' ) }
					onClick={ () => setIsAddingPage( true ) }
				/>
			</SitePanelHeader>
			{ canSearch && (
				<SearchControl
					className="edit-site-site-panel-pages__search"
					label={ __( 'Search pages' ) }
					placeholder={ __( 'Search pages' ) }
					value={ search }
					onChange={ setSearch }
					size="compact"
				/>
			) }
			{ /* Announces when nothing matches, as the list empties. */ }
			<div role="status" className="edit-site-site-panel-pages__status">
				{ ! hasResults && __( 'No pages found.' ) }
			</div>
			<ul
				className="edit-site-site-panel-pages__list"
				aria-label={ __( 'Pages' ) }
			>
				{ showHomepageRow && (
					// There's no page for the homepage: it shows the latest
					// posts, or its page isn't one that can be listed. The row
					// opens it as the home route draws it.
					<Row
						title={ __( 'Homepage' ) }
						meta={ showsPage ? undefined : __( 'Latest posts' ) }
						isCurrent={ isOnHome }
						to="/?canvas=edit"
						action={ homepageActions }
					/>
				) }
				{ frontRow && showFrontRow && (
					<Row
						title={ titleOf( frontRow.record ) }
						meta={ __( 'Homepage' ) }
						isDraft={ frontRow.record.status === 'draft' }
						isCurrent={
							isOnHome || openPageId === frontRow.record.id
						}
						to={ linkTo( frontRow.record.id ) }
						action={ rowActions( frontRow.record.id, true ) }
					/>
				) }
				{ otherRows.map( ( { record, level, guides } ) => (
					<Row
						key={ record.id }
						title={ titleOf( record ) }
						meta={
							record.id === postsPageId
								? __( 'Posts page' )
								: undefined
						}
						isDraft={ record.status === 'draft' }
						level={ level }
						guides={ guides }
						isCurrent={ openPageId === record.id }
						to={ linkTo( record.id ) }
						action={ rowActions( record.id ) }
					/>
				) ) }
			</ul>
			<div className="edit-site-site-panel-pages__footer">
				<WCButton
					variant="secondary"
					size="compact"
					__next40pxDefaultSize={ false }
					onClick={ () => history.navigate( '/page' ) }
				>
					{ __( 'Manage pages' ) }
				</WCButton>
			</div>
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
			{ isAddingPage && (
				<AddNewPostModal
					postType="page"
					onSave={ ( page ) => {
						setIsAddingPage( false );
						history.navigate( linkTo( page.id ) );
					} }
					onClose={ () => setIsAddingPage( false ) }
				/>
			) }
		</div>
	);
}
