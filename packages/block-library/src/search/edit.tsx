import clsx from 'clsx';
import {
	useBlockProps,
	InspectorControls,
	RichText,
	__experimentalUseBorderProps as useBorderProps,
	__experimentalUseColorProps as useColorProps,
	useBackgroundProps,
	__experimentalGetShadowClassesAndStyles as getShadowClassesAndStyles,
	getTypographyClassesAndStyles as useTypographyProps,
	getDimensionsClassesAndStyles as useDimensionsProps,
	store as blockEditorStore,
	__experimentalGetElementClassName,
	useSettings,
	privateApis as blockEditorPrivateApis,
} from '@wordpress/block-editor';
import { useDispatch, useSelect } from '@wordpress/data';
import { useEffect, useRef, useState } from '@wordpress/element';
import {
	ToggleControl,
	ResizableBox,
	__experimentalToolsPanel as ToolsPanel,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
import { SelectControl } from '@wordpress/ui';
import { useResizeObserver } from '@wordpress/compose';
import { Icon } from '@wordpress/icons';
import { __ } from '@wordpress/i18n';
import { __unstableStripHTML as stripHTML } from '@wordpress/dom';
import { speak } from '@wordpress/a11y';
import { Path, SVG } from '@wordpress/primitives';
import type { BlockEditProps } from '@wordpress/blocks';
import { useToolsPanelDropdownMenuProps } from '../utils/hooks';
import { unlock } from '../lock-unlock';
import type { SearchAttributes, SearchTagName } from './types';

// Help text describing each wrapper element option. Kept local to the block
// because the choices and their guidance are specific to the Search block.
const TAG_NAME_MESSAGES: Record< SearchTagName, string > = {
	'': __(
		'Lets the theme decide. Uses the <search> landmark element if the theme opts in, otherwise a <form>.'
	),
	search: __(
		'Wraps the block in a <search> landmark, announced as a search region by assistive technologies.'
	),
	form: __(
		'Uses a <form role="search"> wrapper for backward compatibility with existing theme styles.'
	),
};

const TAG_NAME_ITEMS: Array< { label: string; value: SearchTagName } > = [
	{ label: __( 'Default' ), value: '' },
	{ label: '<search>', value: 'search' },
	{ label: '<form>', value: 'form' },
];

const { globalStylesDataKey } = unlock( blockEditorPrivateApis );

const DIMENSION_PRESET_PREFIX = 'var:preset|dimension|';

type DimensionSize = { slug?: string; size?: string };

// A width or minimum width from an attribute or Global Styles, unless it is
// one of the shapes `styles_for_block_core_search()` refuses: a non-string,
// and the '0' the Width control's "None" step writes.
const getDimension = ( value: unknown ) =>
	typeof value === 'string' && value && '0' !== value ? value : undefined;

// The block's own presets are only defined as CSS variables on the inner
// wrapper, the element the block's `dimensions` selector names, so the block
// itself needs the preset's size. Mirrors
// `block_core_search_resolve_dimension_preset()`.
const resolveDimensionPreset = (
	value: string | undefined,
	presets: unknown
) => {
	if ( ! value?.startsWith( DIMENSION_PRESET_PREFIX ) ) {
		return value;
	}
	const slug = value.slice( DIMENSION_PRESET_PREFIX.length );
	// The setting is a list, or a list for each origin, where a later origin
	// overrides an earlier one with the same slug.
	const lists: unknown[] = Array.isArray( presets )
		? [ presets ]
		: [ 'custom', 'theme', 'default' ].map(
				( origin ) =>
					( presets as Record< string, unknown > | undefined )?.[
						origin
					]
			);
	for ( const list of lists ) {
		const preset = Array.isArray( list )
			? ( list as DimensionSize[] ).find(
					( candidate ) =>
						candidate?.slug === slug &&
						typeof candidate.size === 'string'
				)
			: undefined;
		if ( preset ) {
			return preset.size;
		}
	}
	return `var(--wp--preset--dimension--${ slug
		.replace( /([a-z])([A-Z0-9])/g, '$1-$2' )
		.toLowerCase() })`;
};

type SearchDimensions = { width?: unknown; minWidth?: unknown };

type SearchGlobalStyles = {
	dimensions?: SearchDimensions;
	variations?: Record< string, { dimensions?: SearchDimensions } >;
};

// The width and minimum width Global Styles set for the block. A block style
// variation's values win over the block's, as they do in the global
// stylesheet. Mirrors `block_core_search_get_global_dimensions()`.
const getGlobalDimensions = (
	styles: SearchGlobalStyles | undefined,
	className: string | undefined
) => {
	const variations = [
		...( className ?? '' ).matchAll( /\bis-style-(\S+)/g ),
	].map( ( [ , name ] ) => styles?.variations?.[ name ]?.dimensions );
	const sources = [ ...variations, styles?.dimensions ];
	const find = ( property: keyof SearchDimensions ) =>
		sources
			.map( ( source ) => getDimension( source?.[ property ] ) )
			.find( Boolean );
	return { width: find( 'width' ), minWidth: find( 'minWidth' ) };
};

// A Row child set to Fill or Fixed gets its width from the Row.
const isSizedByParentLayout = ( selfStretch?: string ) =>
	selfStretch === 'fill' ||
	selfStretch === 'fixed' ||
	selfStretch === 'fixedNoShrink';

// Used to calculate border radius adjustment to avoid "fat" corners when
// button is placed inside wrapper.
const DEFAULT_INNER_PADDING = '4px';

// Keep this block-specific icon aligned with the PHP renderer. Unlike the
// Search icon from @wordpress/icons, it remains fill-based so existing theme
// styles continue to work in both the editor and the front end.
const searchBlockIcon = (
	<SVG xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
		<Path d="M13 5c-3.3 0-6 2.7-6 6 0 1.4.5 2.7 1.3 3.7l-3.8 3.8 1.1 1.1 3.8-3.8c1 .8 2.3 1.3 3.7 1.3 3.3 0 6-2.7 6-6S16.3 5 13 5zm0 10.5c-2.5 0-4.5-2-4.5-4.5s2-4.5 4.5-4.5 4.5 2 4.5 4.5-2 4.5-4.5 4.5z" />
	</SVG>
);

// The content box, which `clientWidth` overstates by the horizontal padding.
const getContentWidth = ( element: HTMLElement, style: CSSStyleDeclaration ) =>
	element.clientWidth -
	parseFloat( style.paddingLeft ) -
	parseFloat( style.paddingRight );

// A computed `min-width` or `max-width` comes back in pixels for every unit
// except a percentage, which stays a percentage.
const toPixels = ( length: string, base: number ) =>
	length.endsWith( '%' )
		? ( parseFloat( length ) / 100 ) * base
		: parseFloat( length );

// The overlay has to mirror the limits the wrapper will honour, not just its
// size, or a drag runs past them and the handle leaves the block. The resolved
// `min-width` already covers both the editor's default floor and a smaller
// minimum set on the block, and `max-width: 100%` caps the wrapper to the
// block. ResizableBox cannot be handed a percentage as it is, because it
// resolves one against the overlay's parent, which is the wrapper itself.
function getWidthLimits( wrapper: HTMLElement ) {
	const view = wrapper.ownerDocument.defaultView!;
	const block = wrapper.parentElement;
	const layoutParent = block?.parentElement;
	if ( ! block || ! layoutParent ) {
		return {};
	}
	const blockStyle = view.getComputedStyle( block );
	const parentStyle = view.getComputedStyle( layoutParent );
	const blockWidth = getContentWidth( block, blockStyle );

	let maxWidth = blockWidth;
	// A floated block, or a Row item that neither fills the Row nor has a fixed
	// width, shrinks to fit the wrapper, so the block's width is no limit. The
	// wrapper can grow into the room the block has in its own container, up to
	// the block's `max-width`.
	if (
		blockStyle.float !== 'none' ||
		( parentStyle.display.endsWith( 'flex' ) &&
			blockStyle.flexGrow === '0' &&
			blockStyle.flexBasis === 'auto' )
	) {
		const parentWidth = getContentWidth( layoutParent, parentStyle );
		const edges = [
			blockStyle.paddingLeft,
			blockStyle.paddingRight,
			blockStyle.borderLeftWidth,
			blockStyle.borderRightWidth,
		].reduce( ( sum, length ) => sum + parseFloat( length ), 0 );
		maxWidth =
			parentWidth -
			parseFloat( blockStyle.marginLeft ) -
			parseFloat( blockStyle.marginRight ) -
			edges;
		// A `border-box` maximum includes the padding and border.
		const blockMaxWidth =
			toPixels( blockStyle.maxWidth, parentWidth ) -
			( blockStyle.boxSizing === 'border-box' ? edges : 0 );
		if ( blockMaxWidth < maxWidth ) {
			maxWidth = blockMaxWidth;
		}
	}

	const minWidth = toPixels(
		view.getComputedStyle( wrapper ).minWidth,
		blockWidth
	);
	return {
		minWidth: Number.isNaN( minWidth ) ? undefined : minWidth,
		maxWidth: Number.isNaN( maxWidth ) ? undefined : maxWidth,
	};
}

export default function SearchEdit( {
	className,
	attributes,
	setAttributes,
	toggleSelection,
	isSelected,
	clientId,
}: BlockEditProps< SearchAttributes > ) {
	const {
		label,
		showLabel,
		placeholder,
		align,
		buttonText,
		buttonPosition,
		buttonUseIcon,
		tagName = '',
		style,
	} = attributes;

	const wasJustInsertedIntoNavigationBlock = useSelect(
		( select ) => {
			const { getBlockParentsByBlockName, wasBlockJustInserted } =
				select( blockEditorStore );
			return (
				!! getBlockParentsByBlockName( clientId, 'core/navigation' )
					?.length && wasBlockJustInserted( clientId )
			);
		},
		[ clientId ]
	);
	const { __unstableMarkNextChangeAsNotPersistent } =
		useDispatch( blockEditorStore );

	useEffect( () => {
		if ( wasJustInsertedIntoNavigationBlock ) {
			// This side-effect should not create an undo level.
			__unstableMarkNextChangeAsNotPersistent();
			setAttributes( {
				showLabel: false,
				buttonUseIcon: true,
				buttonPosition: 'button-inside',
			} );
		}
	}, [
		__unstableMarkNextChangeAsNotPersistent,
		wasJustInsertedIntoNavigationBlock,
		setAttributes,
	] );

	const borderRadius = style?.border?.radius;
	let borderProps = useBorderProps( attributes );

	// Check for old deprecated numerical border radius. Done as a separate
	// check so that a borderRadius style won't overwrite the longhand
	// per-corner styles.
	if ( typeof borderRadius === 'number' ) {
		borderProps = {
			...borderProps,
			style: {
				...borderProps.style,
				borderRadius: `${ borderRadius }px`,
			},
		};
	}

	const borderStyle = borderProps.style as React.CSSProperties | undefined;

	const colorProps = useColorProps( attributes );
	const backgroundProps = useBackgroundProps( attributes );
	const shadowProps = getShadowClassesAndStyles( attributes );
	const dimensionsProps = useDimensionsProps( attributes );

	// `dimensionsProps` resolves a preset reference to its CSS variable, the
	// same value Global Styles emits. Only the two shapes
	// `styles_for_block_core_search()` refuses are filtered out here, so the
	// editor and the front end agree: a non-string, and the '0' the Width
	// control's "None" step writes.
	const rawWidth = style?.dimensions?.width;
	const widthStyle =
		typeof rawWidth === 'string' && rawWidth && '0' !== rawWidth
			? ( dimensionsProps.style?.width as string | undefined )
			: undefined;

	// The handles sit in an overlay rather than on the wrapper. re-resizable
	// always writes a width to its own element, so anything it renders in the
	// flow would overwrite whatever CSS resolved to. Measuring the wrapper and
	// sizing the overlay to match keeps the handles in place without the box
	// owning the width.
	const [ wrapperBox, setWrapperBox ] = useState< {
		width: number;
		height: number;
		borderTop: number;
		borderInlineStart: number;
		minWidth?: number;
		maxWidth?: number;
	} | null >( null );
	const observeWrapper = useResizeObserver(
		( [ entry ] ) => {
			const wrapper = entry.target as HTMLElement;
			const { offsetWidth, offsetHeight } = wrapper;
			const wrapperStyle =
				wrapper.ownerDocument.defaultView!.getComputedStyle( wrapper );
			setWrapperBox( {
				width: offsetWidth,
				height: offsetHeight,
				borderTop: parseFloat( wrapperStyle.borderTopWidth ),
				borderInlineStart: parseFloat(
					wrapperStyle.borderInlineStartWidth
				),
				...getWidthLimits( wrapper ),
			} );
		},
		{ box: 'border-box' }
	);

	// Held while dragging so the wrapper follows the handle without writing an
	// attribute on every pointer move.
	const [ temporaryWidth, setTemporaryWidth ] = useState< string | null >(
		null
	);

	const setWidth = ( nextWidth: string ) => {
		setAttributes( {
			style: {
				...style,
				dimensions: { ...style?.dimensions, width: nextWidth },
			},
		} );
	};
	const [ fluidTypographySettings, layout, dimensionSizes ] = useSettings(
		'typography.fluid',
		'layout',
		'dimensions.dimensionSizes'
	);
	const globalSearchStyles = useSelect(
		( select ) =>
			(
				(
					select( blockEditorStore ).getSettings() as Record<
						string | symbol,
						unknown
					>
				 )?.[ globalStylesDataKey ] as
					| { blocks?: Record< string, SearchGlobalStyles > }
					| undefined
			 )?.blocks?.[ 'core/search' ],
		[]
	);
	const typographyProps = useTypographyProps( attributes, {
		typography: {
			fluid: fluidTypographySettings as boolean | undefined,
		},
		layout: {
			wideSize: ( layout as { wideSize?: string } | undefined )?.wideSize,
		},
	} );
	const isButtonPositionInside = 'button-inside' === buttonPosition;
	const isButtonPositionOutside = 'button-outside' === buttonPosition;
	const hasNoButton = 'no-button' === buttonPosition;
	const hasOnlyButton = 'button-only' === buttonPosition;
	const isSearchFieldHidden = hasOnlyButton && ! isSelected;
	const searchFieldRef = useRef< HTMLInputElement >( null );
	const buttonRef = useRef< HTMLButtonElement >( null );

	const getBlockClassNames = () => {
		return clsx(
			className,
			isButtonPositionInside
				? 'wp-block-search__button-inside'
				: undefined,
			isButtonPositionOutside
				? 'wp-block-search__button-outside'
				: undefined,
			hasNoButton ? 'wp-block-search__no-button' : undefined,
			hasOnlyButton ? 'wp-block-search__button-only' : undefined,
			! buttonUseIcon && ! hasNoButton
				? 'wp-block-search__text-button'
				: undefined,
			buttonUseIcon && ! hasNoButton
				? 'wp-block-search__icon-button'
				: undefined,
			isSearchFieldHidden
				? 'wp-block-search__searchfield-hidden'
				: undefined
		);
	};

	const buttonPositionControls = [
		{
			label: __( 'Button outside' ),
			value: 'button-outside',
		},
		{
			label: __( 'Button inside' ),
			value: 'button-inside',
		},
		{
			label: __( 'No button' ),
			value: 'no-button',
		},
		{
			label: __( 'Button only' ),
			value: 'button-only',
		},
	];

	const getResizableSides = () => {
		if ( hasOnlyButton ) {
			return {};
		}

		return {
			right: align !== 'right',
			left: align === 'right',
		};
	};

	const renderTextField = () => {
		// If the input is inside the wrapper, the wrapper gets the border color styles/classes, not the input control.
		const textFieldClasses = clsx(
			'wp-block-search__input',
			hasNoButton ? colorProps.className : undefined,
			hasNoButton ? backgroundProps.className : undefined,
			isButtonPositionInside ? undefined : borderProps.className,
			typographyProps.className
		);
		const textFieldStyles: React.CSSProperties = {
			...( hasNoButton ? colorProps.style : {} ),
			...( hasNoButton ? backgroundProps.style : {} ),
			...( isButtonPositionInside
				? {
						borderRadius: borderStyle?.borderRadius,
						borderTopLeftRadius: borderStyle?.borderTopLeftRadius,
						borderTopRightRadius: borderStyle?.borderTopRightRadius,
						borderBottomLeftRadius:
							borderStyle?.borderBottomLeftRadius,
						borderBottomRightRadius:
							borderStyle?.borderBottomRightRadius,
					}
				: { ...borderStyle, ...shadowProps.style } ),
			...typographyProps.style,
			textDecoration: undefined,
		};

		return (
			<input
				type="search"
				className={ textFieldClasses }
				style={ textFieldStyles }
				aria-label={ __( 'Optional placeholder text' ) }
				// We hide the placeholder field's placeholder when there is a value. This
				// stops screen readers from reading the placeholder field's placeholder
				// which is confusing.
				placeholder={
					placeholder ? undefined : __( 'Optional placeholder…' )
				}
				value={ placeholder }
				onChange={ ( event ) =>
					setAttributes( { placeholder: event.target.value } )
				}
				ref={ searchFieldRef }
			/>
		);
	};

	const renderButton = () => {
		// If the button is inside the wrapper, the wrapper gets the border color styles/classes, not the button.
		const buttonClasses = clsx(
			'wp-block-search__button',
			colorProps.className,
			backgroundProps.className,
			typographyProps.className,
			isButtonPositionInside ? undefined : borderProps.className,
			buttonUseIcon ? 'has-icon' : undefined,
			__experimentalGetElementClassName( 'button' )
		);
		const buttonStyles: React.CSSProperties = {
			...colorProps.style,
			...backgroundProps.style,
			...typographyProps.style,
			...( isButtonPositionInside
				? {
						borderRadius: borderStyle?.borderRadius,
						borderTopLeftRadius: borderStyle?.borderTopLeftRadius,
						borderTopRightRadius: borderStyle?.borderTopRightRadius,
						borderBottomLeftRadius:
							borderStyle?.borderBottomLeftRadius,
						borderBottomRightRadius:
							borderStyle?.borderBottomRightRadius,
					}
				: { ...borderStyle, ...shadowProps.style } ),
		};
		return (
			<>
				{ buttonUseIcon && (
					<button
						type="button"
						className={ buttonClasses }
						style={ buttonStyles }
						aria-label={
							buttonText
								? stripHTML( buttonText )
								: __( 'Search' )
						}
						ref={ buttonRef }
					>
						<Icon icon={ searchBlockIcon } />
					</button>
				) }

				{ ! buttonUseIcon && (
					<RichText
						identifier="buttonText"
						className={ buttonClasses }
						style={ buttonStyles }
						aria-label={ __( 'Button text' ) }
						placeholder={ __( 'Add button text…' ) }
						withoutInteractiveFormatting
						value={ buttonText }
						onChange={ ( html ) =>
							setAttributes( { buttonText: html } )
						}
					/>
				) }
			</>
		);
	};
	const dropdownMenuProps = useToolsPanelDropdownMenuProps();

	const controls = (
		<>
			<InspectorControls>
				<ToolsPanel
					label={ __( 'Settings' ) }
					resetAll={ () => {
						setAttributes( {
							showLabel: true,
							buttonUseIcon: false,
							buttonPosition: 'button-outside',
						} );
					} }
					dropdownMenuProps={ dropdownMenuProps }
				>
					<ToolsPanelItem
						hasValue={ () => ! showLabel }
						label={ __( 'Show label' ) }
						onDeselect={ () => {
							setAttributes( {
								showLabel: true,
							} );
						} }
						isShownByDefault
					>
						<ToggleControl
							checked={ showLabel }
							label={ __( 'Show label' ) }
							onChange={ ( value ) =>
								setAttributes( {
									showLabel: value,
								} )
							}
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						hasValue={ () => buttonPosition !== 'button-outside' }
						label={ __( 'Button position' ) }
						onDeselect={ () => {
							setAttributes( {
								buttonPosition: 'button-outside',
							} );
						} }
						isShownByDefault
					>
						<SelectControl
							value={
								buttonPositionControls.find(
									( item ) => item.value === buttonPosition
								) ?? null
							}
							label={ __( 'Button position' ) }
							onValueChange={ ( item ) => {
								if ( item && item.value !== buttonPosition ) {
									setAttributes( {
										buttonPosition: item.value!,
									} );
								}
							} }
							items={ buttonPositionControls }
						/>
					</ToolsPanelItem>
					{ buttonPosition !== 'no-button' && (
						<ToolsPanelItem
							hasValue={ () => !! buttonUseIcon }
							label={ __( 'Use button with icon' ) }
							onDeselect={ () => {
								setAttributes( {
									buttonUseIcon: false,
								} );
							} }
							isShownByDefault
						>
							<ToggleControl
								checked={ buttonUseIcon }
								label={ __( 'Use button with icon' ) }
								onChange={ ( value ) =>
									setAttributes( {
										buttonUseIcon: value,
									} )
								}
							/>
						</ToolsPanelItem>
					) }
				</ToolsPanel>
			</InspectorControls>
			<InspectorControls group="advanced">
				<SelectControl
					label={ __( 'HTML element' ) }
					value={
						TAG_NAME_ITEMS.find(
							( item ) => item.value === tagName
						) ?? null
					}
					items={ TAG_NAME_ITEMS }
					// Keep the empty-string Default choice selected.
					itemToStringValue={ ( item ) => `tag:${ item.value }` }
					onValueChange={ ( item ) => {
						if ( ! item || item.value === tagName ) {
							return;
						}
						const value = item.value as SearchTagName;
						setAttributes( { tagName: value } );
						// The help text is updated via aria-describedby, which
						// is not re-announced while focus remains on the select.
						// Announce the new description so it is not missed.
						// speak() strips HTML-like tags, which would drop the
						// element names (e.g. <search>) entirely. Remove only the
						// angle brackets so the words are retained when spoken.
						speak(
							TAG_NAME_MESSAGES[ value ].replace( /[<>]/g, '' )
						);
					} }
					description={ TAG_NAME_MESSAGES[ tagName ] }
				/>
			</InspectorControls>
		</>
	);

	const isNonZeroBorderRadius = ( radius: string | number | undefined ) =>
		radius !== undefined && parseInt( String( radius ), 10 ) !== 0;

	const padBorderRadius = ( radius: string | number | undefined ) =>
		isNonZeroBorderRadius( radius )
			? `calc(${ radius } + ${ DEFAULT_INNER_PADDING })`
			: undefined;

	const getWrapperStyles = () => {
		const styles: React.CSSProperties = isButtonPositionInside
			? { ...borderStyle, ...shadowProps.style }
			: {
					borderRadius: borderStyle?.borderRadius,
					borderTopLeftRadius: borderStyle?.borderTopLeftRadius,
					borderTopRightRadius: borderStyle?.borderTopRightRadius,
					borderBottomLeftRadius: borderStyle?.borderBottomLeftRadius,
					borderBottomRightRadius:
						borderStyle?.borderBottomRightRadius,
				};

		if ( isButtonPositionInside ) {
			// We have button inside wrapper and a border radius value to apply.
			// Add default padding so we don't get "fat" corners.
			//
			// CSS calc() is used here to support non-pixel units. The inline
			// style using calc() will only apply if both values have units.

			if ( typeof borderRadius === 'object' ) {
				// Individual corner border radii present.
				const {
					borderTopLeftRadius,
					borderTopRightRadius,
					borderBottomLeftRadius,
					borderBottomRightRadius,
				} = borderStyle!;

				return {
					...styles,
					borderTopLeftRadius: padBorderRadius( borderTopLeftRadius ),
					borderTopRightRadius:
						padBorderRadius( borderTopRightRadius ),
					borderBottomLeftRadius: padBorderRadius(
						borderBottomLeftRadius
					),
					borderBottomRightRadius: padBorderRadius(
						borderBottomRightRadius
					),
				};
			}

			// The inline style using calc() will only apply if both values
			// supplied to calc() have units. Deprecated block's may have
			// unitless integer.
			const radius = Number.isInteger( borderRadius )
				? `${ borderRadius }px`
				: borderRadius;

			styles.borderRadius = `calc(${ radius } + ${ DEFAULT_INNER_PADDING })`;
		}

		return styles;
	};

	const width = temporaryWidth ?? widthStyle;
	// A floated block or a Row item can't resolve a percentage set on the inner
	// wrapper, so for a percentage width it is sized from its parent instead;
	// see style.scss. Every other width renders as before. Global Styles put
	// their width on the inner wrapper too, so it is read here as well. A Row
	// child set to Fill or Fixed gets its size from the Row. Mirrors
	// `styles_for_block_core_search()`.
	const isSizedByParent = isSizedByParentLayout( style?.layout?.selfStretch );
	const ownWidth = temporaryWidth ?? getDimension( rawWidth );
	const globalDimensions =
		ownWidth || isSizedByParent
			? undefined
			: getGlobalDimensions( globalSearchStyles, attributes.className );
	const blockWidth = isSizedByParent
		? undefined
		: resolveDimensionPreset(
				ownWidth ?? globalDimensions?.width,
				dimensionSizes
			);
	const isPercentage = !! blockWidth?.includes( '%' );
	const blockMinWidth = isPercentage
		? resolveDimensionPreset(
				getDimension( style?.dimensions?.minWidth ) ??
					globalDimensions?.minWidth,
				dimensionSizes
			)
		: undefined;

	const blockProps = useBlockProps( {
		className: clsx(
			getBlockClassNames(),
			isPercentage && 'wp-block-search__percentage-width'
		),
		style: {
			...typographyProps.style,
			// Input opts out of text decoration.
			textDecoration: undefined,
			'--wp--block-search--width': isPercentage ? blockWidth : undefined,
			'--wp--block-search--min-width': blockMinWidth,
		} as React.CSSProperties,
	} );

	const labelClassnames = clsx(
		'wp-block-search__label',
		typographyProps.className
	);

	// Reflect an explicit <search> choice in the editor markup so wrapper
	// styles match the front end. The <form> and theme-deferred default keep
	// the historical <div> to avoid nesting a live <form> in the editor.
	const Wrapper = 'search' === tagName ? 'search' : 'div';

	return (
		<>
			{ controls }
			<Wrapper { ...blockProps }>
				{ showLabel && (
					<RichText
						identifier="label"
						className={ labelClassnames }
						aria-label={ __( 'Label text' ) }
						placeholder={ __( 'Add label…' ) }
						withoutInteractiveFormatting
						value={ label }
						onChange={ ( html ) =>
							setAttributes( { label: html } )
						}
						style={ typographyProps.style }
					/>
				) }

				<div
					ref={ observeWrapper }
					className={ clsx(
						'wp-block-search__inside-wrapper',
						isButtonPositionInside
							? borderProps.className
							: undefined
					) }
					style={ {
						...getWrapperStyles(),
						...dimensionsProps.style,
						// A Global Styles width is left to the global
						// stylesheet, so a style variation's width still wins.
						width:
							isPercentage && ownWidth
								? `var(--wp--block-search--inner-width, ${ width })`
								: width,
					} }
				>
					{ isSelected && wrapperBox && (
						<ResizableBox
							className="wp-block-search__resizer"
							size={ {
								width: wrapperBox.width,
								height: wrapperBox.height,
							} }
							// re-resizable writes `position: relative` inline,
							// so only an inline style can override it. An
							// absolute box is placed from inside the wrapper's
							// border, so step back over it to cover the wrapper.
							style={ {
								position: 'absolute',
								top: -wrapperBox.borderTop,
								insetInlineStart: -wrapperBox.borderInlineStart,
							} }
							minWidth={ wrapperBox.minWidth }
							maxWidth={ wrapperBox.maxWidth }
							enable={ getResizableSides() }
							onResizeStart={ ( event, direction, elt ) => {
								toggleSelection!( false );
								// The observer only sees the wrapper, so a
								// container that grew around it left stale limits.
								const limits = getWidthLimits(
									elt.parentElement!
								);
								setWrapperBox(
									( box ) => box && { ...box, ...limits }
								);
							} }
							onResize={ ( event, direction, elt ) =>
								setTemporaryWidth( `${ elt.offsetWidth }px` )
							}
							onResizeStop={ ( event, direction, elt ) => {
								setWidth( `${ elt.offsetWidth }px` );
								setTemporaryWidth( null );
								toggleSelection!( true );
							} }
							showHandle
						/>
					) }
					{ ( isButtonPositionInside ||
						isButtonPositionOutside ||
						hasOnlyButton ) && (
						<>
							{ renderTextField() }
							{ renderButton() }
						</>
					) }

					{ hasNoButton && renderTextField() }
				</div>
			</Wrapper>
		</>
	);
}
