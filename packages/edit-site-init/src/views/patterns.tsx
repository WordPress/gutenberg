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
import { Row, decodePath, normalize } from './row';
import { AddModal, useCanCreate } from './add';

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

interface KindOption {
	id: Kind;
	// In the menu.
	label: string;
	// On a button of its own, when it's the only option.
	buttonLabel: string;
	prepare: () => void;
}

/**
 * A button that does the same for template parts and for patterns: it opens a
 * menu of the two, such as Add… › Template part. With only one of them to
 * choose, the button does it itself.
 *
 * @param props           Component props.
 * @param props.label     What the button says while it opens the menu.
 * @param props.variant   The button's variant: solid for Add, outline for
 *                        Manage.
 * @param props.className A class for the button.
 * @param props.popup     The menu's popup, for its place and its width.
 * @param props.options   The options, each opening a dialog.
 * @param props.onSelect  Called with the chosen option's id.
 */
function KindMenu( {
	label,
	variant,
	className,
	popup,
	options,
	onSelect,
}: {
	label: string;
	variant: 'solid' | 'outline';
	className?: string;
	popup: Pick<
		React.ComponentProps< typeof Menu.Popup >,
		'width' | 'positioner'
	>;
	options: KindOption[];
	onSelect: ( id: Kind ) => void;
} ) {
	if ( ! options.length ) {
		return null;
	}
	if ( options.length === 1 ) {
		const [ option ] = options;
		return (
			<Button
				variant={ variant }
				size="compact"
				className={ className }
				aria-haspopup="dialog"
				// Load what it opens ahead of the click.
				onPointerEnter={ option.prepare }
				onFocus={ option.prepare }
				onClick={ () => onSelect( option.id ) }
			>
				{ option.buttonLabel }
			</Button>
		);
	}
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
						className={ className }
					/>
				}
			>
				{ label }
			</Menu.Trigger>
			<Menu.Popup { ...popup }>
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
 * Whether the theme has template parts: block themes do, and classic themes
 * that opt in, as the Template Part block allows.
 *
 * @return Whether it has, or `undefined` until it's known.
 */
function useSupportsTemplateParts() {
	return useSelect( ( select ) => {
		const theme = select( coreStore ).getCurrentTheme();
		return theme
			? !! theme.theme_supports?.[ 'block-templates' ] ||
					!! theme.theme_supports?.[ 'block-template-parts' ]
			: undefined;
	}, [] );
}

/**
 * The button for adding a template part or a pattern, in the header of the
 * view's panel.
 */
export function PatternsActions() {
	const [ adding, setAdding ] = useState< Kind | null >( null );
	const supportsParts = useSupportsTemplateParts();
	const canCreateParts = useCanCreate( TEMPLATE_PART_POST_TYPE );
	const canCreatePatterns = useCanCreate( PATTERN_POST_TYPE );

	if ( supportsParts === undefined ) {
		return null;
	}

	const options = [
		supportsParts &&
			canCreateParts && {
				id: 'template-parts',
				label: __( 'Template part' ),
				buttonLabel: __( 'Add template part' ),
				prepare: () => loadRouteStage( TEMPLATE_PART_LIST_MODULE ),
			},
		canCreatePatterns && {
			id: 'patterns',
			label: __( 'Pattern' ),
			buttonLabel: __( 'Add pattern' ),
			prepare: () => loadRouteStage( PATTERN_LIST_MODULE ),
		},
	].filter( Boolean ) as KindOption[];

	return (
		<>
			<KindMenu
				label={ __( 'Add…' ) }
				variant="solid"
				popup={ {
					positioner: <Menu.Positioner side="bottom" align="end" />,
				} }
				options={ options }
				onSelect={ setAdding }
			/>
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
		</>
	);
}

/**
 * The site's template parts and patterns, by name. Selecting one opens it in
 * the editor. Patterns can be inserted into whatever the editor has open, and
 * template parts into an open template.
 */
export function PatternsView() {
	const { pathname } = useLocation();
	const registry = useRegistry();
	const [ managing, setManaging ] = useState< Kind | null >( null );
	const supportsParts = useSupportsTemplateParts();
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

	const { parts, patterns, hasResolved } = useSelect(
		( select ) => {
			const { getEntityRecords, hasFinishedResolution } =
				select( coreStore );
			const resolved = ( postType: string ) =>
				hasFinishedResolution( 'getEntityRecords', [
					'postType',
					postType,
					ALL_QUERY,
				] );
			return {
				parts: supportsParts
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
					( ! supportsParts ||
						resolved( TEMPLATE_PART_POST_TYPE ) ) &&
					resolved( PATTERN_POST_TYPE ),
			};
		},
		[ supportsParts ]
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
	// Load what an option opens ahead of the click.
	const manageOptions = [
		supportsParts && {
			id: 'template-parts',
			label: __( 'Template parts' ),
			buttonLabel: __( 'Manage template parts' ),
			prepare: () => loadManageDrawer( TEMPLATE_PART_LIST_MODULE ),
		},
		{
			id: 'patterns',
			label: __( 'Patterns' ),
			buttonLabel: __( 'Manage patterns' ),
			prepare: () => loadManageDrawer( PATTERN_LIST_MODULE ),
		},
	].filter( Boolean ) as KindOption[];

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
						<section aria-labelledby={ partsHeadingId }>
							<Text
								variant="heading-sm"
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
						<section aria-labelledby={ patternsHeadingId }>
							<Text
								variant="heading-sm"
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
			<div className={ styles.footer }>
				<KindMenu
					label={ __( 'Manage…' ) }
					variant="outline"
					className={ styles.manage }
					popup={ {
						// As wide as the button.
						width: 'anchor',
						positioner: (
							<Menu.Positioner side="top" align="start" />
						),
					} }
					options={ manageOptions }
					onSelect={ setManaging }
				/>
			</div>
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
