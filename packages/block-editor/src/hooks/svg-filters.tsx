import { hasBlockSupport } from '@wordpress/blocks';
import type { BlockType } from '@wordpress/blocks';
import { __experimentalToolsPanelItem as ToolsPanelItem } from '@wordpress/components';
import { useInstanceId } from '@wordpress/compose';
import { useSelect } from '@wordpress/data';
import { useCallback, useMemo } from '@wordpress/element';
import { escapeAttribute } from '@wordpress/escape-html';
import { privateApis as globalStylesEnginePrivateApis } from '@wordpress/global-styles-engine';
import { SwitchControl } from '@wordpress/ui';
import InspectorControls from '../components/inspector-controls';
import { useBlockEditingMode } from '../components/block-editing-mode';
import { useResolvedStyle } from '../components/global-styles/inherited-value-context';
import { store as blockEditorStore } from '../store';
import { unlock } from '../lock-unlock';
import { getDuotoneSelector } from './duotone';
import { cleanEmptyObject, useStyleOverride } from './utils';
import type { PanelStyle } from '../components/global-styles/types';
import type {
	BlockListBlockFeatureProps,
	BlockSVGFilter,
	ResetAllFilter,
} from './types';

const { getDuotoneFilter } = unlock( globalStylesEnginePrivateApis );

const EMPTY_ARRAY: never[] = [];

// Attributes a registered filter can set on its `filter` element.
const ALLOWED_ATTRIBUTES = [
	'x',
	'y',
	'width',
	'height',
	'filterUnits',
	'primitiveUnits',
	'color-interpolation-filters',
];

/**
 * Returns the SVG filters registered with `register_block_svg_filter()`.
 *
 * @return The registered filters, in registration order.
 */
function useBlockSVGFilters(): BlockSVGFilter[] {
	return useSelect(
		( select ) =>
			// The server sends the registered filters in the settings.
			( select( blockEditorStore ).getSettings()
				.__experimentalBlockSVGFilters as
				BlockSVGFilter[] | undefined ) ?? EMPTY_ARRAY,
		[]
	);
}

/**
 * Returns the names of the registered filters a block uses.
 *
 * @param style The block's style attribute.
 *
 * @return The filter names.
 */
function getFilterNames( style?: PanelStyle ): string[] {
	const names = ( style?.filter as { svg?: unknown } | undefined )?.svg;
	return Array.isArray( names ) ? names : EMPTY_ARRAY;
}

/**
 * Returns the `filter` element of a registered filter.
 *
 * @param filter A registered filter.
 * @param id     ID of the element.
 *
 * @return The `filter` element.
 */
export function getSVGFilterMarkup( filter: BlockSVGFilter, id: string ) {
	const attributes = Object.entries( filter.attributes ?? {} )
		.filter( ( [ attribute ] ) => ALLOWED_ATTRIBUTES.includes( attribute ) )
		.map(
			( [ attribute, value ] ) =>
				` ${ attribute }="${ escapeAttribute( String( value ) ) }"`
		)
		.join( '' );
	return `<filter id="${ escapeAttribute( id ) }"${ attributes }>${
		filter.primitives
	}</filter>`;
}

/**
 * Returns the Duotone part of a block's filter list, which goes first.
 *
 * @param duotone The block's Duotone, or the one it inherits.
 * @param id      ID for the block's own Duotone filter, for custom colors.
 *
 * @return The `url()` of the Duotone filter, and its SVG if the editor has no
 *         filter for it yet.
 */
export function getDuotoneFilterValue(
	duotone: unknown,
	id: string
): { value?: string; svg?: string } {
	if ( Array.isArray( duotone ) ) {
		return {
			value: `url(#${ id })`,
			svg: getDuotoneFilter( id, duotone ),
		};
	}
	if ( typeof duotone !== 'string' ) {
		return {};
	}
	// The editor has a filter for each Duotone preset.
	const [ , slug ] =
		duotone.match(
			/^(?:var:preset\|duotone\||var\(--wp--preset--duotone--)([^)]+)\)?$/
		) ?? [];
	// Any other value, such as `unset`, removes the inherited Duotone.
	return slug ? { value: `url(#wp-duotone-${ slug })` } : {};
}

function SVGFiltersPanel( {
	clientId,
	style,
	setAttributes,
}: {
	clientId: string;
	style?: PanelStyle;
	setAttributes: ( attributes: Record< string, unknown > ) => void;
} ) {
	const filters = useBlockSVGFilters();
	const blockEditingMode = useBlockEditingMode();
	const resetAllFilter = useCallback(
		( attributes: { style?: PanelStyle } ) => ( {
			...attributes,
			style: {
				...attributes.style,
				filter: { ...attributes.style?.filter, svg: undefined },
			},
		} ),
		[]
	);

	if ( ! filters.length || blockEditingMode !== 'default' ) {
		return null;
	}

	const names = getFilterNames( style );
	const setFilter = ( filterName: string, isOn: boolean ) => {
		const newNames = names.filter( ( name ) => name !== filterName );
		if ( isOn ) {
			newNames.push( filterName );
		}
		setAttributes( {
			style: cleanEmptyObject( {
				...style,
				filter: {
					...style?.filter,
					svg: newNames.length ? newNames : undefined,
				},
			} ),
		} );
	};

	return (
		<InspectorControls
			group="filter"
			// The filter reads the style attribute.
			resetAllFilter={ resetAllFilter as ResetAllFilter }
		>
			{ filters.map( ( filter ) => {
				const isOn = names.includes( filter.name );
				return (
					<ToolsPanelItem
						key={ filter.name }
						label={ filter.label }
						hasValue={ () => isOn }
						onSelect={ () => setFilter( filter.name, true ) }
						onDeselect={ () => setFilter( filter.name, false ) }
						panelId={ clientId }
					>
						<SwitchControl
							label={ filter.label }
							checked={ isOn }
							onCheckedChange={ ( checked ) =>
								setFilter( filter.name, checked )
							}
						/>
					</ToolsPanelItem>
				);
			} ) }
		</InspectorControls>
	);
}

// Used for generating the instance ID.
const SVG_FILTERS_BLOCK_PROPS_REFERENCE = {};

function useBlockProps( {
	name,
	style,
	className,
}: BlockListBlockFeatureProps & { style?: PanelStyle; className?: string } ) {
	const filters = useBlockSVGFilters();
	const id = useInstanceId( SVG_FILTERS_BLOCK_PROPS_REFERENCE );
	const names = getFilterNames( style );
	const usedFilters = useMemo(
		() =>
			names.length
				? filters.filter( ( filter ) => names.includes( filter.name ) )
				: EMPTY_ARRAY,
		[ filters, names ]
	);
	const selector = useMemo(
		() => ( usedFilters.length ? getDuotoneSelector( name ) : null ),
		[ usedFilters, name ]
	);
	const shouldRender = !! selector && usedFilters.length > 0;
	const duotone = style?.color?.duotone;
	// Only read global styles when the list needs the inherited Duotone.
	const { value: inheritedValue } = useResolvedStyle(
		shouldRender && duotone === undefined ? name : null,
		className
	);
	const filterClass = `wp-svg-filters-${ id }`;
	const duotoneFilter = getDuotoneFilterValue(
		duotone ?? inheritedValue?.filter?.duotone,
		`${ filterClass }-duotone`
	);

	const override = useMemo( () => {
		if ( ! shouldRender ) {
			return {};
		}
		const values = duotoneFilter.value ? [ duotoneFilter.value ] : [];
		const svgs = duotoneFilter.svg ? [ duotoneFilter.svg ] : [];
		usedFilters.forEach( ( filter, index ) => {
			const filterId = `${ filterClass }-${ index }`;
			values.push( `url(#${ filterId })` );
			svgs.push( getSVGFilterMarkup( filter, filterId ) );
		} );
		// Repeat the class so the list wins over the Duotone rule.
		const scopedSelector = ( selector as string )
			.split( ',' )
			.map(
				( selectorPart ) =>
					`.${ filterClass }.${ filterClass }${ selectorPart.trim() }`
			)
			.join( ', ' );
		return {
			css: `${ scopedSelector }{filter:${ values.join( ' ' ) };}`,
			svg: svgs.join( '' ),
		};
	}, [
		shouldRender,
		selector,
		filterClass,
		usedFilters,
		duotoneFilter.value,
		duotoneFilter.svg,
	] );

	useStyleOverride( override );

	return {
		className: shouldRender ? filterClass : '',
	};
}

export default {
	edit: SVGFiltersPanel,
	useBlockProps,
	attributeKeys: [ 'style', 'className' ],
	hasSupport( name: string | BlockType ) {
		return hasBlockSupport( name, 'filter.duotone' );
	},
};
