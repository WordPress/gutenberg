import type { ComponentType } from 'react';
import clsx from 'clsx';
import { useSelect, useRegistry } from '@wordpress/data';
import { useEffect, useState } from '@wordpress/element';
import { store as coreStore } from '@wordpress/core-data';
import { decodeEntities } from '@wordpress/html-entities';
import { __ } from '@wordpress/i18n';
import { home, page as pageIcon } from '@wordpress/icons';
import { useNavigate, privateApis as routePrivateApis } from '@wordpress/route';
import { unlock } from '@wordpress/routes-lock-unlock';
import { store as bootStore } from '@wordpress/boot';
import {
	Badge,
	// The rail's views are built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	Button,
	Icon,
	Spinner,
	Text,
} from '@wordpress/ui';
import styles from './pages.module.scss';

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

function Row( {
	icon,
	title,
	meta,
	badge,
	level = 1,
	isCurrent,
	onClick,
}: {
	icon: React.JSX.Element;
	title: string;
	meta?: string;
	badge?: string;
	level?: number;
	isCurrent: boolean;
	onClick: () => void;
} ) {
	return (
		<li>
			<button
				type="button"
				className={ clsx( styles.row, {
					[ styles[ 'is-current' ] ]: isCurrent,
				} ) }
				style={ { '--level': level } as React.CSSProperties }
				aria-current={ isCurrent || undefined }
				onClick={ onClick }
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
			</button>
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
	const navigate = useNavigate();
	const { pathname } = useLocation();
	const registry = useRegistry();
	const [ isManaging, setIsManaging ] = useState( false );

	const { records, hasResolved, base } = useSelect( ( select ) => {
		const { getEntityRecords, hasFinishedResolution, getEntityRecord } =
			select( coreStore );
		return {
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
	}, [] );

	const showsPage = base?.show_on_front === 'page';
	const frontPageId = showsPage ? toPageId( base?.page_on_front ) : null;
	const postsPageId = showsPage ? toPageId( base?.page_for_posts ) : null;
	const isOnHome = pathname === '/';

	const linkTo = ( id: number ) =>
		registry.select( bootStore ).getEntityLink( 'page', id );
	const open = ( to: string | undefined ) => {
		if ( to && to !== pathname ) {
			navigate( { to } );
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
	// The front page comes first, like the homepage row it stands in for.
	const frontRow = rows.find( ( { record } ) => record.id === frontPageId );
	const otherRows = rows.filter( ( row ) => row !== frontRow );

	return (
		<div className={ styles.view }>
			<ul className={ styles.list } aria-label={ __( 'Pages' ) }>
				{ ! frontRow && (
					// There's no page to list for the homepage: it shows the
					// latest posts, or its page isn't one that can be listed. The
					// row opens it as the home route draws it.
					<Row
						icon={ home }
						title={ __( 'Homepage' ) }
						meta={ showsPage ? undefined : __( 'Latest posts' ) }
						isCurrent={ isOnHome }
						onClick={ () => open( '/' ) }
					/>
				) }
				{ frontRow && (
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
							pathname === linkTo( frontRow.record.id )
						}
						onClick={ () => open( linkTo( frontRow.record.id ) ) }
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
							isCurrent={ pathname === to }
							onClick={ () => open( to ) }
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
		</div>
	);
}
