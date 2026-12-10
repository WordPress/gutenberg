import type { ComponentType } from 'react';
import { useSelect, useRegistry } from '@wordpress/data';
import { useEffect, useState } from '@wordpress/element';
import { store as coreStore } from '@wordpress/core-data';
import { decodeEntities } from '@wordpress/html-entities';
import { __ } from '@wordpress/i18n';
import { navigation } from '@wordpress/icons';
import { privateApis as routePrivateApis } from '@wordpress/route';
import { unlock } from '@wordpress/routes-lock-unlock';
import { store as bootStore } from '@wordpress/boot';
import {
	EmptyState,
	// The rail's views are built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	SearchInput,
	Spinner,
	Text,
} from '@wordpress/ui';
import styles from './list.module.scss';
import { NAVIGATION_LIST_MODULE } from './manage';
import { loadRouteStage } from './route-module';
import { AddButton, AddModal, useCanCreate } from './add';
import { Row, normalize, useUnsavedIds } from './row';

const { useLocation } = unlock( routePrivateApis );

const NAVIGATION_POST_TYPE = 'wp_navigation';

// The navigation list asks for the same, so the two share the records.
const MENUS_QUERY = {
	per_page: -1,
	status: [ 'publish', 'draft' ],
	order: 'desc',
	orderby: 'date',
};

interface MenuRecord {
	id: number;
	status?: string;
	title?: { rendered?: string; raw?: string };
}

type InsertButtonType = ComponentType< { menuId: number; title: string } >;

const titleOf = ( record: MenuRecord ) =>
	decodeEntities( record.title?.rendered || record.title?.raw || '' ) ||
	__( '(no title)' );

/**
 * The site's menus, by name. Selecting a menu opens it in the editor.
 *
 * A menu shows wherever a Navigation block uses it, so it has no place of its
 * own: this is where to find every one. A menu can be inserted from its row,
 * as a Navigation block that uses it.
 */
export function MenusView() {
	const unsavedIds = useUnsavedIds( NAVIGATION_POST_TYPE );
	const { pathname } = useLocation();
	const registry = useRegistry();
	const [ search, setSearch ] = useState( '' );
	/*
	 * The row just selected, highlighted straight away rather than once the
	 * route has loaded and the URL has caught up.
	 */
	const [ pendingPath, setPendingPath ] = useState< string | null >( null );
	useEffect( () => setPendingPath( null ), [ pathname ] );
	const currentPath = pendingPath ?? pathname;
	const [ isAdding, setIsAdding ] = useState( false );
	const canCreate = useCanCreate( NAVIGATION_POST_TYPE );

	// The Insert button travels with the navigation list's module.
	const [ InsertButton, setInsertButton ] =
		useState< InsertButtonType | null >( null );
	useEffect( () => {
		let isMounted = true;
		loadRouteStage( NAVIGATION_LIST_MODULE ).then( ( stage ) => {
			if ( isMounted ) {
				setInsertButton( () => stage.InsertButton );
			}
		} );
		return () => {
			isMounted = false;
		};
	}, [] );

	const { isBlockTheme, records, hasResolved } = useSelect( ( select ) => {
		const { getCurrentTheme, getEntityRecords, hasFinishedResolution } =
			select( coreStore );
		const theme = getCurrentTheme();
		return {
			isBlockTheme: theme ? !! theme.is_block_theme : undefined,
			records: getEntityRecords(
				'postType',
				NAVIGATION_POST_TYPE,
				MENUS_QUERY
			) as MenuRecord[] | null,
			hasResolved: hasFinishedResolution( 'getEntityRecords', [
				'postType',
				NAVIGATION_POST_TYPE,
				MENUS_QUERY,
			] ),
		};
	}, [] );

	// Classic themes manage their menus in Appearance › Menus.
	if ( isBlockTheme === false ) {
		return (
			<EmptyState.Root>
				<EmptyState.Icon icon={ navigation } />
				<EmptyState.Title>{ __( 'No menus' ) }</EmptyState.Title>
				<EmptyState.Description>
					{ __( 'Your theme doesn’t use block menus.' ) }
				</EmptyState.Description>
			</EmptyState.Root>
		);
	}

	if ( isBlockTheme === undefined || ! hasResolved ) {
		return (
			<div className={ styles.loading }>
				<Spinner />
			</div>
		);
	}

	// Shown with the list, or with no menus yet.
	const footer = canCreate && (
		<>
			<div className={ styles.footer }>
				<AddButton
					postType={ NAVIGATION_POST_TYPE }
					label={ __( 'Add menu' ) }
					isDialog
					// Load the modal ahead of the click.
					onPrepare={ () => loadRouteStage( NAVIGATION_LIST_MODULE ) }
					onClick={ () => setIsAdding( true ) }
				/>
			</div>
			<AddModal
				module={ NAVIGATION_LIST_MODULE }
				open={ isAdding }
				onClose={ () => setIsAdding( false ) }
			/>
		</>
	);

	if ( ! records?.length ) {
		return (
			<div className={ styles.view }>
				<EmptyState.Root>
					<EmptyState.Icon icon={ navigation } />
					<EmptyState.Title>{ __( 'No menus' ) }</EmptyState.Title>
					<EmptyState.Description>
						{ __(
							'Menus you make with a Navigation block are listed here.'
						) }
					</EmptyState.Description>
				</EmptyState.Root>
				{ footer }
			</div>
		);
	}

	const linkTo = ( id: number ) =>
		registry
			.select( bootStore )
			.getEntityLink( NAVIGATION_POST_TYPE, id ) ??
		`/types/${ NAVIGATION_POST_TYPE }/edit/${ id }`;

	const query = normalize( search.trim() );
	const rows = records
		.map( ( record ) => ( { record, title: titleOf( record ) } ) )
		.filter(
			( { title } ) => ! query || normalize( title ).includes( query )
		)
		.sort( ( a, b ) => a.title.localeCompare( b.title ) );

	return (
		<div className={ styles.view }>
			<div className={ styles.search }>
				<SearchInput
					size="compact"
					aria-label={ __( 'Search menus' ) }
					placeholder={ __( 'Search menus' ) }
					value={ search }
					onValueChange={ ( value ) => setSearch( value ) }
				/>
			</div>
			{ /* Announces when nothing matches, as the list empties. */ }
			<div role="status" className={ styles.status }>
				{ rows.length === 0 && (
					<Text variant="body-sm">{ __( 'No menus found.' ) }</Text>
				) }
			</div>
			<ul className={ styles.list } aria-label={ __( 'Menus' ) }>
				{ rows.map( ( { record, title } ) => {
					const to = linkTo( record.id );
					return (
						<Row
							key={ record.id }
							isUnsaved={ unsavedIds.has( String( record.id ) ) }
							title={ title }
							badge={
								record.status === 'draft'
									? __( 'Draft' )
									: undefined
							}
							isCurrent={
								currentPath === to ||
								// The navigation list's Edit action opens it here.
								currentPath ===
									`/navigation/edit/${ record.id }`
							}
							to={ to }
							onSelect={ setPendingPath }
							action={
								InsertButton && (
									<InsertButton
										menuId={ record.id }
										title={ title }
									/>
								)
							}
						/>
					);
				} ) }
			</ul>
			{ footer }
		</div>
	);
}
