import { useSelect, useRegistry } from '@wordpress/data';
import { useEffect, useState } from '@wordpress/element';
import { store as coreStore } from '@wordpress/core-data';
import { decodeEntities } from '@wordpress/html-entities';
import { __ } from '@wordpress/i18n';
import { layout } from '@wordpress/icons';
import { privateApis as routePrivateApis } from '@wordpress/route';
import { unlock } from '@wordpress/routes-lock-unlock';
import { store as bootStore } from '@wordpress/boot';
import {
	// The rail's views are built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	Button,
	EmptyState,
	// eslint-disable-next-line @wordpress/use-recommended-components
	SearchInput,
	Spinner,
	Text,
} from '@wordpress/ui';
import styles from './list.module.scss';
import { Manage, TEMPLATE_LIST_MODULE, loadManageDrawer } from './manage';
import { Row, decodePath, normalize, useUnsavedIds, canSearch } from './row';
import { AddButton, AddModal } from './add';
import { loadRouteStage } from './route-module';

const { useLocation } = unlock( routePrivateApis );

const TEMPLATE_POST_TYPE = 'wp_template';

// The template list asks for the same, so the two share the records.
const TEMPLATES_QUERY = { per_page: -1 };

interface TemplateRecord {
	id: string;
	slug: string;
	title?: { rendered?: string; raw?: string };
}

/*
 * While the homepage shows the latest posts, WordPress draws it with the
 * first of these templates that exists.
 */
const HOMEPAGE_TEMPLATE_SLUGS = [ 'front-page', 'home', 'index' ];

const titleOf = ( record: TemplateRecord ) =>
	decodeEntities( record.title?.rendered || record.title?.raw || '' ) ||
	record.slug;

/**
 * The theme's templates, by name. Selecting a template opens it in the
 * editor.
 */
export function TemplatesView() {
	const unsavedIds = useUnsavedIds( TEMPLATE_POST_TYPE );
	const { pathname } = useLocation();
	const registry = useRegistry();
	const [ isManaging, setIsManaging ] = useState( false );
	const [ isAdding, setIsAdding ] = useState( false );
	const [ search, setSearch ] = useState( '' );
	/*
	 * The row just selected, highlighted straight away rather than once the
	 * route has loaded and the URL has caught up.
	 */
	const [ pendingPath, setPendingPath ] = useState< string | null >( null );
	useEffect( () => setPendingPath( null ), [ pathname ] );
	const currentPath = decodePath( pendingPath ?? pathname );

	const { supportsTemplates, records, hasResolved, showsLatestPosts } =
		useSelect( ( select ) => {
			const {
				getCurrentTheme,
				getEntityRecord,
				getEntityRecords,
				hasFinishedResolution,
			} = select( coreStore );
			const theme = getCurrentTheme();
			return {
				// Block themes, and classic themes that opt in.
				supportsTemplates: theme
					? !! theme.theme_supports?.[ 'block-templates' ]
					: undefined,
				records: getEntityRecords(
					'postType',
					TEMPLATE_POST_TYPE,
					TEMPLATES_QUERY
				) as TemplateRecord[] | null,
				hasResolved: hasFinishedResolution( 'getEntityRecords', [
					'postType',
					TEMPLATE_POST_TYPE,
					TEMPLATES_QUERY,
				] ),
				showsLatestPosts:
					(
						getEntityRecord( 'root', '__unstableBase' ) as
							{ show_on_front?: string } | undefined
					 )?.show_on_front === 'posts',
			};
		}, [] );

	if ( supportsTemplates === false ) {
		return (
			<EmptyState.Root>
				<EmptyState.Icon icon={ layout } />
				<EmptyState.Title>{ __( 'No templates' ) }</EmptyState.Title>
				<EmptyState.Description>
					{ __( 'Your theme doesn’t use block templates.' ) }
				</EmptyState.Description>
			</EmptyState.Root>
		);
	}

	if ( supportsTemplates === undefined || ! hasResolved ) {
		return (
			<div className={ styles.loading }>
				<Spinner />
			</div>
		);
	}

	const linkTo = ( id: string ) =>
		registry.select( bootStore ).getEntityLink( TEMPLATE_POST_TYPE, id ) ??
		`/types/${ TEMPLATE_POST_TYPE }/edit/${ encodeURIComponent( id ) }`;

	const homepageTemplateId = showsLatestPosts
		? HOMEPAGE_TEMPLATE_SLUGS.map( ( slug ) =>
				records?.find( ( record ) => record.slug === slug )
			).find( Boolean )?.id
		: undefined;

	const query = normalize( search.trim() );
	const rows = ( records ?? [] )
		.map( ( record ) => ( { record, title: titleOf( record ) } ) )
		.filter(
			( { record, title } ) =>
				! query ||
				normalize( title ).includes( query ) ||
				normalize( record.slug ).includes( query )
		)
		.sort( ( a, b ) => a.title.localeCompare( b.title ) );

	return (
		<div className={ styles.view }>
			{ canSearch( records?.length ?? 0, search ) && (
				<div className={ styles.search }>
					<SearchInput
						size="compact"
						aria-label={ __( 'Search templates' ) }
						placeholder={ __( 'Search templates' ) }
						value={ search }
						onValueChange={ ( value ) => setSearch( value ) }
					/>
				</div>
			) }
			{ /* Announces when nothing matches, as the list empties. */ }
			<div role="status" className={ styles.status }>
				{ rows.length === 0 && (
					<Text variant="body-sm">
						{ __( 'No templates found.' ) }
					</Text>
				) }
			</div>
			<ul className={ styles.list } aria-label={ __( 'Templates' ) }>
				{ rows.map( ( { record, title } ) => {
					const to = linkTo( record.id );
					const isHomepage = record.id === homepageTemplateId;
					return (
						<Row
							key={ record.id }
							isUnsaved={ unsavedIds.has( String( record.id ) ) }
							title={ title }
							meta={ isHomepage ? __( 'Homepage' ) : undefined }
							isCurrent={ currentPath === decodePath( to ) }
							to={ to }
							onSelect={ setPendingPath }
						/>
					);
				} ) }
			</ul>
			<div className={ styles.footer }>
				<AddButton
					postType={ TEMPLATE_POST_TYPE }
					label={ __( 'Add template' ) }
					isDialog
					// Load the modal ahead of the click.
					onPrepare={ () => loadRouteStage( TEMPLATE_LIST_MODULE ) }
					onClick={ () => setIsAdding( true ) }
				/>
				<Button
					variant="outline"
					size="compact"
					className={ styles.manage }
					aria-haspopup="dialog"
					// Load the drawer ahead of the click.
					onPointerEnter={ () =>
						loadManageDrawer( TEMPLATE_LIST_MODULE )
					}
					onFocus={ () => loadManageDrawer( TEMPLATE_LIST_MODULE ) }
					onClick={ () => setIsManaging( true ) }
				>
					{ __( 'Manage templates' ) }
				</Button>
			</div>
			<Manage
				module={ TEMPLATE_LIST_MODULE }
				postType={ TEMPLATE_POST_TYPE }
				open={ isManaging }
				onClose={ () => setIsManaging( false ) }
			/>
			<AddModal
				module={ TEMPLATE_LIST_MODULE }
				open={ isAdding }
				onClose={ () => setIsAdding( false ) }
			/>
		</div>
	);
}
