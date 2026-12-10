import clsx from 'clsx';
import {
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
	useSyncExternalStore,
} from '@wordpress/element';
import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { __ } from '@wordpress/i18n';
import { Link } from '@wordpress/route';
import { ThemeProvider } from '@wordpress/theme';
import {
	Badge,
	Icon,
	// The rail's views are built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	Popover,
	Text,
} from '@wordpress/ui';
import styles from './list.module.scss';

// Folds case and accents, so "cafe" finds "Café".
/*
 * A list offers search once it has more rows than this. Up to about ten, a
 * list is quicker to scan than to search, and the field is only clutter.
 */
const SEARCH_THRESHOLD = 10;

/**
 * Whether a list should offer search: once it has more rows than can be
 * scanned at a glance, or while a search is under way, so the field doesn't
 * vanish as its own query narrows the list.
 *
 * @param count  How many rows the list has, unfiltered.
 * @param search The current query.
 * @return Whether to show the search field.
 */
export const canSearch = ( count: number, search: string ) =>
	count > SEARCH_THRESHOLD || search !== '';

export const normalize = ( text: string ) =>
	text
		.normalize( 'NFD' )
		.replace( /\p{Diacritic}/gu, '' )
		.toLocaleLowerCase();

// Template and template part ids hold slashes, which a path may carry
// encoded or not.
export const decodePath = ( path: string ) => {
	try {
		return decodeURIComponent( path );
	} catch {
		return path;
	}
};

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

/*
 * Previews show on hover, so only where there's a pointer that hovers, and
 * room beside the rail for them: wp-admin's medium breakpoint.
 */
const CAN_PREVIEW = '(hover: hover) and (min-width: 782px)';

function subscribeToCanPreview( onChange: () => void ) {
	const query = window.matchMedia( CAN_PREVIEW );
	query.addEventListener( 'change', onChange );
	return () => query.removeEventListener( 'change', onChange );
}

const getCanPreview = () => window.matchMedia( CAN_PREVIEW ).matches;

// How long the pointer rests on a row before its preview shows, so moving
// down the list doesn't draw a preview for every row it passes.
const PREVIEW_DELAY = 500;

/**
 * A preview of what a row opens, in a popover beside the row. It's anchored
 * to the row rather than triggered by it, so the row stays a plain link: the
 * preview only adds to what the row says, and doesn't take focus.
 *
 * @param props          Component props.
 * @param props.open     Whether the preview shows.
 * @param props.anchor   The row, which the preview sits beside.
 * @param props.onClose  Closes the preview, as on Escape.
 * @param props.children The preview, rendered only while it shows.
 */
function RowPreview( {
	open,
	anchor,
	onClose,
	children,
}: {
	open: boolean;
	anchor: React.RefObject< HTMLElement | null >;
	onClose: () => void;
	children: React.ReactNode;
} ) {
	return (
		<Popover.Root
			open={ open }
			onOpenChange={ ( nextOpen ) => ! nextOpen && onClose() }
		>
			<Popover.Popup
				className={ styles.preview }
				// The row already says what it opens to assistive technology.
				aria-hidden
				initialFocus={ false }
				finalFocus={ false }
				positioner={
					<Popover.Positioner
						anchor={ anchor }
						side="inline-end"
						align="start"
						// Clear of the rail's panel.
						sideOffset={ 16 }
					/>
				}
			>
				{ /*
				 * Cut off inside the popover's surface, so its shadow, which
				 * the surface draws, isn't.
				 */ }
				<div className={ styles[ 'preview-content' ] }>
					{ children }
				</div>
			</Popover.Popup>
		</Popover.Root>
	);
}

/**
 * Returns the ids of a post type's records with changes that aren't saved,
 * so their rows can say so. Opening another record keeps those changes in
 * the editor, for the Save button.
 *
 * @param postType The post type.
 * @return The ids, as strings.
 */
export function useUnsavedIds( postType: string ) {
	const ids = useSelect(
		( select ) =>
			select( coreStore )
				.__experimentalGetDirtyEntityRecords()
				.filter(
					( { kind, name } ) =>
						kind === 'postType' && name === postType
				)
				.map( ( { key } ) => String( key ) )
				.join( ',' ),
		[ postType ]
	);
	return useMemo( () => new Set( ids ? ids.split( ',' ) : [] ), [ ids ] );
}

/**
 * Where a row sits in a tree: whether it's its parent's last child, and, for
 * each ancestor's line to the left of its own, whether that line carries on
 * below it.
 */
export interface RowGuides {
	columns: boolean[];
	isLast: boolean;
}

/**
 * The lines that show a row's place in a tree: its ancestors' lines that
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
		<span className={ styles.guides } aria-hidden>
			{ guides.columns.map(
				( carriesOn, index ) =>
					carriesOn && (
						<span
							key={ index }
							className={ styles[ 'guide-line' ] }
							style={ column( index ) }
						/>
					)
			) }
			<span
				className={ styles[ 'guide-elbow' ] }
				style={ column( level - 2 ) }
			/>
			{ ! guides.isLast && (
				<span
					className={ styles[ 'guide-line' ] }
					style={ column( level - 2 ) }
				/>
			) }
		</span>
	);
}

/**
 * A row in one of the rail's lists, which opens what it stands for in the
 * editor.
 *
 * @param props             Component props.
 * @param props.icon        The row's icon. Lists whose rows would all
 *                          show the same one leave it out.
 * @param props.title       What the row opens.
 * @param props.meta        A note at the row's end, such as "Homepage".
 * @param props.badge       A status badge, such as "Draft".
 * @param props.badgeIntent The badge's intent, "draft" unless given.
 * @param props.isUnsaved   Whether what the row opens has unsaved changes.
 * @param props.level       How deep in a tree the row is, 1 at the top.
 * @param props.guides      The lines that join the row to its parent, for a
 *                          row below the top of a tree.
 * @param props.isCurrent   Whether the editor shows what the row opens.
 * @param props.to          The route the row opens.
 * @param props.onSelect    Called with `to` when the row is selected.
 * @param props.action      A control for the row, such as a settings button.
 * @param props.preview     A preview of what the row opens, shown beside it
 *                          while a mouse rests on the row, on desktop.
 */
export function Row( {
	icon,
	title,
	meta,
	badge,
	badgeIntent = 'draft',
	isUnsaved = false,
	level = 1,
	guides,
	isCurrent,
	to,
	onSelect,
	action,
	preview,
}: {
	icon?: React.JSX.Element;
	title: string;
	meta?: string;
	badge?: string;
	badgeIntent?: 'draft' | 'informational';
	isUnsaved?: boolean;
	level?: number;
	guides?: RowGuides;
	isCurrent: boolean;
	to: string;
	onSelect: ( to: string ) => void;
	/**
	 * A button can't sit inside the link, so it's laid over the row's end,
	 * and the row still spans the list.
	 */
	action?: React.ReactNode;
	preview?: React.ReactNode;
} ) {
	const itemRef = useRef< HTMLLIElement >( null );
	const [ seed, setSeed ] = useState< string | null >( null );
	const canPreview = useSyncExternalStore(
		subscribeToCanPreview,
		getCanPreview
	);
	const hasPreview = !! preview && canPreview;
	const [ isPreviewOpen, setIsPreviewOpen ] = useState( false );
	const previewTimerRef = useRef< ReturnType< typeof setTimeout > >();
	const closePreview = () => {
		clearTimeout( previewTimerRef.current );
		setIsPreviewOpen( false );
	};
	useEffect( () => () => clearTimeout( previewTimerRef.current ), [] );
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
			onPointerEnter={ ( event ) => {
				// A mouse, not touch or a pen, which can't rest on a row.
				if ( hasPreview && event.pointerType === 'mouse' ) {
					clearTimeout( previewTimerRef.current );
					previewTimerRef.current = setTimeout(
						() => setIsPreviewOpen( true ),
						PREVIEW_DELAY
					);
				}
			} }
			onPointerLeave={ closePreview }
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
				 * rests on the row, and it can open in a new tab.
				 */ }
				<Link
					to={ to }
					className={ clsx( styles.row, {
						[ styles[ 'is-current' ] ]: isCurrent,
					} ) }
					style={ { '--level': level } as React.CSSProperties }
					aria-current={ isCurrent ? 'page' : undefined }
					onClick={ ( event: React.MouseEvent ) => {
						closePreview();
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
					{ guides && level > 1 && (
						<RowGuideLines level={ level } guides={ guides } />
					) }
					{ icon && (
						<Icon
							className={ styles.icon }
							icon={ icon }
							size={ 20 }
						/>
					) }
					<Text className={ styles.title }>{ title }</Text>
					{ isUnsaved && (
						<span
							className={ styles.unsaved }
							role="img"
							aria-label={ __( 'Unsaved changes' ) }
						/>
					) }
					{ meta && (
						<Text variant="body-sm" className={ styles.meta }>
							{ meta }
						</Text>
					) }
					{ badge && (
						<Badge
							intent={ badgeIntent }
							className={ styles.badge }
						>
							{ badge }
						</Badge>
					) }
				</Link>
				{ action && <div className={ styles.action }>{ action }</div> }
				{ hasPreview && (
					<RowPreview
						open={ isPreviewOpen }
						anchor={ itemRef }
						onClose={ closePreview }
					>
						{ preview }
					</RowPreview>
				) }
			</ThemeProvider>
		</li>
	);
}
