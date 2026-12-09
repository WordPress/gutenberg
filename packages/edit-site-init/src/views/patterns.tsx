import type { ComponentType } from 'react';
import { useSelect, useRegistry } from '@wordpress/data';
import { useEffect, useId, useState } from '@wordpress/element';
import { store as coreStore } from '@wordpress/core-data';
import { decodeEntities } from '@wordpress/html-entities';
import { __ } from '@wordpress/i18n';
import {
	footer,
	header,
	navigationOverlay,
	plus,
	sidebar,
	symbol,
	symbolFilled,
} from '@wordpress/icons';
import { privateApis as routePrivateApis } from '@wordpress/route';
import { unlock } from '@wordpress/routes-lock-unlock';
import { store as bootStore } from '@wordpress/boot';
import {
	// The rail's views are built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	Button,
	EmptyState,
	// eslint-disable-next-line @wordpress/use-recommended-components
	IconButton,
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
	// eslint-disable-next-line @wordpress/use-recommended-components
	SearchInput,
	Spinner,
	Text,
} from '@wordpress/ui';
import styles from './list.module.scss';
import {
	Manage,
	PATTERN_LIST_MODULE,
	TEMPLATE_PART_LIST_MODULE,
	loadManageDrawer,
} from './manage';
import { loadRouteStage } from './route-module';
import { Row, decodePath, normalize, useUnsavedIds } from './row';
import { AddModal, useCanCreate } from './add';
import { HeaderAction } from './header-action';

const { useLocation } = unlock( routePrivateApis );

const TEMPLATE_PART_POST_TYPE = 'wp_template_part';
const PATTERN_POST_TYPE = 'wp_block';

// The template part and pattern lists ask for the same, so they share the
// records.
const ALL_QUERY = { per_page: -1 };

const AREA_ICONS: Record< string, React.JSX.Element > = {
	header,
	footer,
	sidebar,
	'navigation-overlay': navigationOverlay,
};

interface TemplatePartRecord {
	id: string;
	slug: string;
	theme?: string;
	area?: string;
	title?: { rendered?: string; raw?: string };
	content?: { raw?: string };
}

interface PatternRecord {
	id: number;
	wp_pattern_sync_status?: string;
	title?: { rendered?: string; raw?: string };
	content?: { raw?: string };
}

const titleOf = (
	record: TemplatePartRecord | PatternRecord,
	fallback: string
) =>
	decodeEntities( record.title?.raw || record.title?.rendered || '' ) ||
	fallback;

type InsertPartButtonType = ComponentType< {
	templatePart: TemplatePartRecord;
	title: string;
} >;

type InsertPatternButtonType = ComponentType< {
	pattern: PatternRecord;
	title: string;
} >;

type PreviewType = ComponentType< { content: string } >;

type Kind = 'template-parts' | 'patterns';

interface FooterOption {
	id: Kind;
	// In the menu.
	label: string;
	// On a button of its own, when it's the only option.
	buttonLabel: string;
	prepare: () => void;
}

/**
 * The "+" in the panel's header, which opens a menu of the record types to
 * add, such as Template part and Pattern.
 *
 * @param props          Component props.
 * @param props.options  The options, each opening a dialog.
 * @param props.onSelect Called with the chosen option's id.
 */
function AddMenu( {
	options,
	onSelect,
}: {
	options: FooterOption[];
	onSelect: ( id: Kind ) => void;
} ) {
	return (
		<Menu.Root modal={ false }>
			<Menu.Trigger
				onPointerEnter={ () => options.forEach( ( o ) => o.prepare() ) }
				onFocus={ () => options.forEach( ( o ) => o.prepare() ) }
				render={
					<IconButton
						icon={ plus }
						label={ __( 'Add' ) }
						size="compact"
						variant="minimal"
						tone="neutral"
					/>
				}
			/>
			<Menu.Popup
				positioner={ <Menu.Positioner side="bottom" align="end" /> }
			>
				{ options.map( ( option ) => (
					<Menu.Item
						key={ option.id }
						onClick={ () => onSelect( option.id ) }
					>
						<Menu.ItemLabel>{ option.label }</Menu.ItemLabel>
					</Menu.Item>
				) ) }
			</Menu.Popup>
		</Menu.Root>
	);
}

/**
 * A footer button that opens a menu of options, one for each record type,
 * such as Add… › Template part.
 *
 * @param props          Component props.
 * @param props.label    What the button says.
 * @param props.variant  The button's variant: solid for Add, outline for
 *                       Manage.
 * @param props.options  The options, each opening a dialog.
 * @param props.onSelect Called with the chosen option's id.
 */
function FooterMenu( {
	label,
	variant,
	options,
	onSelect,
}: {
	label: string;
	variant: 'solid' | 'outline';
	options: FooterOption[];
	onSelect: ( id: Kind ) => void;
} ) {
	return (
		// Not modal, like the editor's other menus: the page keeps scrolling
		// while it's open.
		<Menu.Root modal={ false }>
			<Menu.Trigger
				onPointerEnter={ () => options.forEach( ( o ) => o.prepare() ) }
				onFocus={ () => options.forEach( ( o ) => o.prepare() ) }
				render={
					<Button
						variant={ variant }
						size="compact"
						className={ styles.manage }
					/>
				}
			>
				{ label }
			</Menu.Trigger>
			<Menu.Popup
				// As wide as the button.
				width="anchor"
				positioner={ <Menu.Positioner side="top" align="start" /> }
			>
				{ options.map( ( option ) => (
					<Menu.Item
						key={ option.id }
						onClick={ () => onSelect( option.id ) }
					>
						<Menu.ItemLabel>{ option.label }</Menu.ItemLabel>
					</Menu.Item>
				) ) }
			</Menu.Popup>
		</Menu.Root>
	);
}

/**
 * The site's template parts and patterns, by name. Selecting one opens it in
 * the editor. Patterns can be inserted into whatever the editor has open, and
 * template parts into an open template.
 */
export function PatternsView() {
	const unsavedPartIds = useUnsavedIds( TEMPLATE_PART_POST_TYPE );
	const unsavedPatternIds = useUnsavedIds( PATTERN_POST_TYPE );
	const { pathname } = useLocation();
	const registry = useRegistry();
	const [ managing, setManaging ] = useState< Kind | null >( null );
	const [ adding, setAdding ] = useState< Kind | null >( null );
	const canCreateParts = useCanCreate( TEMPLATE_PART_POST_TYPE );
	const canCreatePatterns = useCanCreate( PATTERN_POST_TYPE );
	const [ search, setSearch ] = useState( '' );
	/*
	 * The row just selected, highlighted straight away rather than once the
	 * route has loaded and the URL has caught up.
	 */
	const [ pendingPath, setPendingPath ] = useState< string | null >( null );
	useEffect( () => setPendingPath( null ), [ pathname ] );
	const currentPath = decodePath( pendingPath ?? pathname );
	const partsHeadingId = useId();
	const patternsHeadingId = useId();

	const { supportsParts, parts, patterns, hasResolved } = useSelect(
		( select ) => {
			const { getCurrentTheme, getEntityRecords, hasFinishedResolution } =
				select( coreStore );
			const theme = getCurrentTheme();
			// Block themes, and classic themes that opt in, as the Template
			// Part block allows.
			const _supportsParts = theme
				? !! theme.theme_supports?.[ 'block-templates' ] ||
					!! theme.theme_supports?.[ 'block-template-parts' ]
				: undefined;
			const resolved = ( postType: string ) =>
				hasFinishedResolution( 'getEntityRecords', [
					'postType',
					postType,
					ALL_QUERY,
				] );
			return {
				supportsParts: _supportsParts,
				parts: _supportsParts
					? ( getEntityRecords(
							'postType',
							TEMPLATE_PART_POST_TYPE,
							ALL_QUERY
						) as TemplatePartRecord[] | null )
					: [],
				patterns: getEntityRecords(
					'postType',
					PATTERN_POST_TYPE,
					ALL_QUERY
				) as PatternRecord[] | null,
				hasResolved:
					( ! _supportsParts ||
						resolved( TEMPLATE_PART_POST_TYPE ) ) &&
					resolved( PATTERN_POST_TYPE ),
			};
		},
		[]
	);

	/*
	 * The Insert buttons travel with the list routes' modules: the template
	 * part list's and the pattern list's.
	 */
	const [ InsertPartButton, setInsertPartButton ] =
		useState< InsertPartButtonType | null >( null );
	const [ InsertPatternButton, setInsertPatternButton ] =
		useState< InsertPatternButtonType | null >( null );
	// So is the hover preview, with the pattern list's.
	const [ Preview, setPreview ] = useState< PreviewType | null >( null );
	useEffect( () => {
		let isMounted = true;
		loadRouteStage( PATTERN_LIST_MODULE ).then( ( stage ) => {
			if ( isMounted ) {
				setInsertPatternButton( () => stage.InsertButton );
				setPreview( () => stage.Preview );
			}
		} );
		return () => {
			isMounted = false;
		};
	}, [] );
	useEffect( () => {
		if ( ! supportsParts ) {
			return;
		}
		let isMounted = true;
		loadRouteStage( TEMPLATE_PART_LIST_MODULE ).then( ( stage ) => {
			if ( isMounted ) {
				setInsertPartButton( () => stage.InsertButton );
			}
		} );
		return () => {
			isMounted = false;
		};
	}, [ supportsParts ] );

	if ( supportsParts === undefined || ! hasResolved ) {
		return (
			<div className={ styles.loading }>
				<Spinner />
			</div>
		);
	}

	const linkTo = ( postType: string, id: string | number ) =>
		registry.select( bootStore ).getEntityLink( postType, id ) ??
		`/types/${ postType }/edit/${ encodeURIComponent( id ) }`;

	const query = normalize( search.trim() );
	const matches = ( title: string ) =>
		! query || normalize( title ).includes( query );
	const partRows = ( parts ?? [] )
		.map( ( record ) => ( {
			record,
			title: titleOf( record, record.slug ),
		} ) )
		.filter( ( { title } ) => matches( title ) )
		.sort( ( a, b ) => a.title.localeCompare( b.title ) );
	const patternRows = ( patterns ?? [] )
		.map( ( record ) => ( {
			record,
			title: titleOf( record, __( '(no title)' ) ),
		} ) )
		.filter( ( { title } ) => matches( title ) )
		.sort( ( a, b ) => a.title.localeCompare( b.title ) );

	const isEmpty = ! parts?.length && ! patterns?.length;
	const partsOption = { id: 'template-parts' as const };
	const patternsOption = { id: 'patterns' as const };
	// Load what an option opens ahead of the click.
	const addOptions: FooterOption[] = [
		supportsParts &&
			canCreateParts && {
				...partsOption,
				label: __( 'Template part' ),
				buttonLabel: __( 'Add template part' ),
				prepare: () => loadRouteStage( TEMPLATE_PART_LIST_MODULE ),
			},
		canCreatePatterns && {
			...patternsOption,
			label: __( 'Pattern' ),
			buttonLabel: __( 'Add pattern' ),
			prepare: () => loadRouteStage( PATTERN_LIST_MODULE ),
		},
	].filter( Boolean ) as FooterOption[];
	const manageOptions: FooterOption[] = [
		supportsParts && {
			...partsOption,
			label: __( 'Template parts' ),
			buttonLabel: __( 'Manage template parts' ),
			prepare: () => loadManageDrawer( TEMPLATE_PART_LIST_MODULE ),
		},
		{
			...patternsOption,
			label: __( 'Patterns' ),
			buttonLabel: __( 'Manage patterns' ),
			prepare: () => loadManageDrawer( PATTERN_LIST_MODULE ),
		},
	].filter( Boolean ) as FooterOption[];

	const isNothingFound =
		! isEmpty && ! partRows.length && ! patternRows.length;

	return (
		<div className={ styles.view }>
			{ isEmpty ? (
				<EmptyState.Root>
					<EmptyState.Icon icon={ symbol } />
					<EmptyState.Title>{ __( 'No patterns' ) }</EmptyState.Title>
					<EmptyState.Description>
						{ __(
							'Patterns and template parts you make are listed here.'
						) }
					</EmptyState.Description>
				</EmptyState.Root>
			) : (
				<>
					<div className={ styles.search }>
						<SearchInput
							size="compact"
							aria-label={ __( 'Search patterns' ) }
							placeholder={ __( 'Search patterns' ) }
							value={ search }
							onValueChange={ ( value ) => setSearch( value ) }
						/>
					</div>
					{ /* Announces when nothing matches, as the lists empty. */ }
					<div role="status" className={ styles.status }>
						{ isNothingFound && (
							<Text variant="body-sm">
								{ __( 'No patterns found.' ) }
							</Text>
						) }
					</div>
					{ partRows.length > 0 && (
						<section
							className={ styles.group }
							aria-labelledby={ partsHeadingId }
						>
							<Text
								variant="body-md"
								className={ styles[ 'group-heading' ] }
								render={ <h3 id={ partsHeadingId } /> }
							>
								{ __( 'Template parts' ) }
							</Text>
							<ul className={ styles.list }>
								{ partRows.map( ( { record, title } ) => {
									const to = linkTo(
										TEMPLATE_PART_POST_TYPE,
										record.id
									);
									return (
										<Row
											key={ record.id }
											isUnsaved={ unsavedPartIds.has(
												String( record.id )
											) }
											icon={
												AREA_ICONS[
													record.area ?? ''
												] ?? symbolFilled
											}
											title={ title }
											isCurrent={
												currentPath === decodePath( to )
											}
											to={ to }
											onSelect={ setPendingPath }
											preview={
												Preview && (
													<Preview
														content={
															record.content
																?.raw ?? ''
														}
													/>
												)
											}
											action={
												InsertPartButton && (
													<InsertPartButton
														templatePart={ record }
														title={ title }
													/>
												)
											}
										/>
									);
								} ) }
							</ul>
						</section>
					) }
					{ patternRows.length > 0 && (
						<section
							className={ styles.group }
							aria-labelledby={ patternsHeadingId }
						>
							<Text
								variant="body-md"
								className={ styles[ 'group-heading' ] }
								render={ <h3 id={ patternsHeadingId } /> }
							>
								{ __( 'Patterns' ) }
							</Text>
							<ul className={ styles.list }>
								{ patternRows.map( ( { record, title } ) => {
									const to = linkTo(
										PATTERN_POST_TYPE,
										record.id
									);
									return (
										<Row
											key={ record.id }
											isUnsaved={ unsavedPatternIds.has(
												String( record.id )
											) }
											icon={ symbol }
											title={ title }
											badge={
												record.wp_pattern_sync_status ===
												'unsynced'
													? undefined
													: __( 'Synced' )
											}
											badgeIntent="informational"
											isCurrent={
												currentPath === decodePath( to )
											}
											to={ to }
											onSelect={ setPendingPath }
											preview={
												Preview && (
													<Preview
														content={
															record.content
																?.raw ?? ''
														}
													/>
												)
											}
											action={
												InsertPatternButton && (
													<InsertPatternButton
														pattern={ record }
														title={ title }
													/>
												)
											}
										/>
									);
								} ) }
							</ul>
						</section>
					) }
				</>
			) }
			{ addOptions.length === 1 && (
				<HeaderAction>
					<IconButton
						icon={ plus }
						label={ addOptions[ 0 ].buttonLabel }
						size="compact"
						variant="minimal"
						tone="neutral"
						aria-haspopup="dialog"
						onPointerEnter={ addOptions[ 0 ].prepare }
						onFocus={ addOptions[ 0 ].prepare }
						onClick={ () => setAdding( addOptions[ 0 ].id ) }
					/>
				</HeaderAction>
			) }
			{ addOptions.length > 1 && (
				<HeaderAction>
					<AddMenu options={ addOptions } onSelect={ setAdding } />
				</HeaderAction>
			) }
			<div className={ styles.footer }>
				{ manageOptions.length === 1 ? (
					<Button
						variant="outline"
						size="compact"
						className={ styles.manage }
						aria-haspopup="dialog"
						// Load the drawer ahead of the click.
						onPointerEnter={ manageOptions[ 0 ].prepare }
						onFocus={ manageOptions[ 0 ].prepare }
						onClick={ () => setManaging( manageOptions[ 0 ].id ) }
					>
						{ manageOptions[ 0 ].buttonLabel }
					</Button>
				) : (
					<FooterMenu
						label={ __( 'Manage…' ) }
						variant="outline"
						options={ manageOptions }
						onSelect={ setManaging }
					/>
				) }
			</div>
			<AddModal
				module={ TEMPLATE_PART_LIST_MODULE }
				open={ adding === 'template-parts' }
				onClose={ () => setAdding( null ) }
			/>
			<AddModal
				module={ PATTERN_LIST_MODULE }
				open={ adding === 'patterns' }
				onClose={ () => setAdding( null ) }
			/>
			{ supportsParts && (
				<Manage
					module={ TEMPLATE_PART_LIST_MODULE }
					postType={ TEMPLATE_PART_POST_TYPE }
					open={ managing === 'template-parts' }
					onClose={ () => setManaging( null ) }
				/>
			) }
			<Manage
				module={ PATTERN_LIST_MODULE }
				postType={ PATTERN_POST_TYPE }
				open={ managing === 'patterns' }
				onClose={ () => setManaging( null ) }
			/>
		</div>
	);
}
