import clsx from 'clsx';
import { __, _x, sprintf } from '@wordpress/i18n';
import { getBlockSupport, hasBlockSupport } from '@wordpress/blocks';
import type { BlockType } from '@wordpress/blocks';
import {
	BoxControl,
	__experimentalToggleGroupControl as ToggleGroupControl,
	__experimentalToggleGroupControlOption as ToggleGroupControlOption,
	__experimentalToolsPanelItem as ToolsPanelItem,
	__experimentalUnitControl as UnitControl,
	__experimentalUseCustomUnits as useCustomUnits,
} from '@wordpress/components';
import { useInstanceId } from '@wordpress/compose';
import { useSelect } from '@wordpress/data';
import { useMemo } from '@wordpress/element';
import { privateApis as globalStylesEnginePrivateApis } from '@wordpress/global-styles-engine';
import { SelectControl, Stack } from '@wordpress/ui';
import { useSettings } from '../components/use-settings';
import InspectorControls from '../components/inspector-controls';
import useBlockDisplayInformation from '../components/use-block-display-information';
import { cleanEmptyObject, useStyleOverride } from './utils';
import {
	DEFAULT_BLOCK_STYLE_STATE,
	getStyleForState,
	setStyleForState,
} from './block-style-state';
import { store as blockEditorStore } from '../store';
import { unlock } from '../lock-unlock';
import type {
	BlockListBlockFeatureProps,
	BlockSupportEditProps,
	PositionAttributes,
	PositionBlockStyle,
	PositionCSSOptions,
	PositionPanelProps,
	PositionStyle,
	PositionValueProps,
	ResetPositionProps,
	ResponsivePositionCSSOptions,
} from './types';

const { getResponsiveMediaQueries, getViewportBreakpoints } = unlock(
	globalStylesEnginePrivateApis
);

const POSITION_SUPPORT_KEY = 'position';

// The default position is stored as an empty string, but the select treats
// an empty value as no selection and shows its placeholder.
const DEFAULT_OPTION = {
	value: '__default',
	label: __( 'Default' ),
};

const STICKY_OPTION = {
	value: 'sticky',
	label: _x( 'Sticky', 'Name for the value of the CSS position property' ),
	description: __(
		'The block will stick to the edge of the window instead of scrolling.'
	),
};

const FIXED_OPTION = {
	value: 'fixed',
	label: _x( 'Fixed', 'Name for the value of the CSS position property' ),
	description: __( 'The block will not move when the page is scrolled.' ),
};

const POSITION_SIDES = [ 'top', 'right', 'bottom', 'left' ] as const;
const VALID_POSITION_TYPES: Array< string | undefined > = [ 'sticky', 'fixed' ];

/**
 * Get calculated position CSS.
 *
 * @param props          Component props.
 * @param props.selector Selector to use.
 * @param props.style    Style object.
 * @return The generated CSS rules.
 */
export function getPositionCSS( {
	selector,
	style,
}: PositionCSSOptions ): string {
	let output = '';

	const { type: positionType }: PositionStyle = style?.position || {};

	if ( ! VALID_POSITION_TYPES.includes( positionType ) ) {
		return output;
	}

	output += `${ selector } {`;
	output += `position: ${ positionType };`;

	POSITION_SIDES.forEach( ( side ) => {
		if ( style?.position?.[ side ] !== undefined ) {
			// The check above found the side.
			output += `${ side }: ${ style!.position![ side ] };`;
		}
	} );

	if ( positionType === 'sticky' || positionType === 'fixed' ) {
		// TODO: Replace hard-coded z-index value with a z-index preset approach in theme.json.
		output += `z-index: 10`;
	}
	output += `}`;

	return output;
}

/**
 * Returns the position set in a viewport state of a style object, if any.
 *
 * @param style    Style object.
 * @param viewport Viewport state name, e.g. `@mobile`.
 * @return The viewport state's position configuration.
 */
function getViewportPosition(
	style: PositionBlockStyle | undefined,
	viewport: string
): PositionStyle | undefined {
	return (
		getStyleForState( style, {
			viewport,
			pseudo: DEFAULT_BLOCK_STYLE_STATE.pseudo,
		} ) as PositionBlockStyle | undefined
	 )?.position;
}

/**
 * Get calculated position CSS for responsive viewport states.
 *
 * Viewport states inherit any values they do not set from the default
 * viewport's position configuration. Generated rules are wrapped in the
 * matching breakpoint media query.
 *
 * @param props                  Component props.
 * @param props.selector         Selector to use.
 * @param props.style            Style object.
 * @param props.viewportSettings Viewport breakpoint settings.
 * @return The generated CSS rules.
 */
export function getResponsivePositionCSS( {
	selector,
	style,
	viewportSettings,
}: ResponsivePositionCSSOptions ): string {
	return Object.entries( getResponsiveMediaQueries( viewportSettings ) )
		.map( ( [ viewport, mediaQuery ] ) => {
			const viewportPosition = getViewportPosition( style, viewport );

			if ( ! viewportPosition ) {
				return '';
			}

			const css = getPositionCSS( {
				selector,
				style: {
					position: { ...style?.position, ...viewportPosition },
				},
			} );

			if ( css ) {
				return `${ mediaQuery }{${ css }}`;
			}

			// The viewport state clears the position type inherited from the
			// default state. The default state's `position` declaration isn't
			// itself wrapped in a media query, so without an explicit reset it
			// would still apply at this breakpoint.
			if ( VALID_POSITION_TYPES.includes( style?.position?.type ) ) {
				return `${ mediaQuery }{${ selector }{position: static;}}`;
			}

			return '';
		} )
		.filter( Boolean )
		.join( '' );
}

/**
 * Get CSS that makes a template part stick in place of its only child block.
 *
 * A sticky block can only stick within its parent. A template part wrapper has
 * no height of its own, so when the block is its only child, the block has
 * nowhere to move. This gives the template part the block's sticky position
 * instead, in each viewport range where the block resolves to sticky. Template
 * parts don't support position, so there's no rule of their own to conflict
 * with.
 *
 * The template part selector has the same specificity as the block's own
 * selector.
 *
 * @param props                  Component props.
 * @param props.selector         Selector for the block.
 * @param props.style            Style object.
 * @param props.viewportSettings Viewport breakpoint settings.
 * @return The generated CSS rules.
 */
export function getStickyTemplatePartPositionCSS( {
	selector,
	style,
	viewportSettings,
}: ResponsivePositionCSSOptions ): string {
	// The block list appender is shown after the inner blocks while the template
	// part block is selected, so also match when it's the only other child.
	const templatePartSelector =
		`:where(.wp-block-template-part):has(` +
		`> ${ selector }:where(:only-child),` +
		`> ${ selector }:where(:first-child) + :where(.block-list-appender:last-child)` +
		`)`;
	const mediaQueries = getResponsiveMediaQueries( viewportSettings );
	const viewportPositions = Object.fromEntries(
		Object.keys( mediaQueries )
			.map( ( viewport ) => [
				viewport,
				getViewportPosition( style, viewport ),
			] )
			.filter( ( [ , position ] ) => !! position )
	) as Record< string, PositionStyle >;

	const getStickyCSS = ( position?: PositionStyle ) =>
		position?.type === 'sticky'
			? getPositionCSS( {
					selector: templatePartSelector,
					style: { position },
				} )
			: '';

	if ( ! Object.keys( viewportPositions ).length ) {
		return getStickyCSS( style?.position );
	}

	// Output a rule for each viewport range where the block is sticky, rather
	// than a default rule plus resets. A reset would override a theme's own
	// template part position in ranges where the block isn't sticky.
	const breakpoints = getViewportBreakpoints( viewportSettings );
	const desktopBreakpoint = breakpoints.tablet ?? breakpoints.mobile;
	const ranges = {
		...mediaQueries,
		'@desktop': `@media (width > ${ desktopBreakpoint })`,
	};

	return Object.entries( ranges )
		.map( ( [ viewport, mediaQuery ] ) => {
			const position = viewportPositions[ viewport ]
				? { ...style?.position, ...viewportPositions[ viewport ] }
				: style?.position;
			const css = getStickyCSS( position );
			return css ? `${ mediaQuery }{${ css }}` : '';
		} )
		.join( '' );
}

/**
 * Returns the position types used across the default and responsive viewport
 * states of a style object.
 *
 * @param style            Style object.
 * @param viewportSettings Viewport breakpoint settings.
 * @return Position types, in default-then-viewport order.
 */
function getPositionTypes(
	style: PositionBlockStyle | undefined,
	viewportSettings: unknown
): Array< string | undefined > {
	const types = new Set< string | undefined >();

	if ( VALID_POSITION_TYPES.includes( style?.position?.type ) ) {
		// The check above found the position type.
		types.add( style!.position!.type );
	}

	Object.keys( getResponsiveMediaQueries( viewportSettings ) ).forEach(
		( viewport ) => {
			const viewportPosition = getViewportPosition( style, viewport );
			const type = viewportPosition
				? { ...style?.position, ...viewportPosition }.type
				: undefined;

			if ( VALID_POSITION_TYPES.includes( type ) ) {
				types.add( type );
			}
		}
	);

	return [ ...types ];
}

/**
 * Determines if there is sticky position support.
 *
 * @param blockType Block name or Block Type object.
 *
 * @return Whether there is support.
 */
export function hasStickyPositionSupport(
	blockType: string | BlockType
): boolean {
	const support = getBlockSupport( blockType, POSITION_SUPPORT_KEY );
	return !! (
		true === support ||
		( support as { sticky?: boolean } | undefined )?.sticky
	);
}

/**
 * Determines if there is fixed position support.
 *
 * @param blockType Block name or Block Type object.
 *
 * @return Whether there is support.
 */
export function hasFixedPositionSupport(
	blockType: string | BlockType
): boolean {
	const support = getBlockSupport( blockType, POSITION_SUPPORT_KEY );
	return !! (
		true === support ||
		( support as { fixed?: boolean } | undefined )?.fixed
	);
}

/**
 * Determines if there is position support.
 *
 * @param blockType Block name or Block Type object.
 *
 * @return Whether there is support.
 */
export function hasPositionSupport( blockType: string | BlockType ): boolean {
	const support = getBlockSupport( blockType, POSITION_SUPPORT_KEY );
	return !! support;
}

/**
 * Checks if there is a current value in the position block support attributes.
 *
 * @param props            Block props.
 * @param props.attributes Block attributes.
 * @return Whether or not the block has a position value set.
 */
export function hasPositionValue( props: PositionValueProps ): boolean {
	return props.attributes.style?.position?.type !== undefined;
}

/**
 * Checks if the block is currently set to a sticky or fixed position.
 * This check is helpful for determining how to position block toolbars or other elements.
 *
 * @param attributes Block attributes.
 * @return Whether or not the block is set to a sticky or fixed position.
 */
export function hasStickyOrFixedPositionValue(
	attributes?: PositionAttributes
): boolean {
	const positionType = attributes?.style?.position?.type;
	return positionType === 'sticky' || positionType === 'fixed';
}

/**
 * Resets the position block support attributes. This can be used when disabling
 * the position support controls for a block via a `ToolsPanel`.
 *
 * @param props               Block props.
 * @param props.attributes    Block's attributes.
 * @param props.setAttributes Function to set block's attributes.
 */
export function resetPosition( {
	attributes = {},
	setAttributes,
}: ResetPositionProps ) {
	const { style = {} }: { style?: PositionBlockStyle } = attributes;

	setAttributes( {
		style: cleanEmptyObject( {
			...style,
			position: {
				...style?.position,
				type: undefined,
				top: undefined,
				right: undefined,
				bottom: undefined,
				left: undefined,
			},
		} ),
	} );
}

/**
 * Custom hook that checks if position settings have been disabled.
 *
 * @param $0      Block props.
 * @param $0.name The name of the block.
 *
 * @return Whether padding setting is disabled.
 */
export function useIsPositionDisabled( {
	name: blockName,
}: { name?: string } = {} ): boolean {
	const [ allowFixed, allowSticky ] = useSettings(
		'position.fixed',
		'position.sticky'
	);
	const isDisabled = ! allowFixed && ! allowSticky;

	// Callers pass the block name.
	return ! hasPositionSupport( blockName as string ) || isDisabled;
}

// Picks the offset sides of a position style, leaving out the position type.
function getPositionSides( position: PositionStyle | undefined ) {
	return Object.fromEntries(
		POSITION_SIDES.map( ( side ) => [ side, position?.[ side ] ] )
	);
}

/*
 * Position controls rendered in an inspector control panel.
 *
 * @param props
 *
 * @return Position panel.
 */
export function PositionPanelPure( {
	style = {},
	clientId,
	name: blockName,
	setAttributes,
}: PositionPanelProps ) {
	const allowFixed = hasFixedPositionSupport( blockName );
	const allowSticky = hasStickyPositionSupport( blockName );
	const [ spacingUnits ] = useSettings( 'spacing.units' );
	const units = useCustomUnits( {
		availableUnits: ( spacingUnits as string[] | undefined ) || [
			'%',
			'px',
			'em',
			'rem',
			'vw',
		],
	} );

	const { firstParentClientId, selectedState } = useSelect(
		( select ) => {
			const { getBlockParents } = select( blockEditorStore );
			const { getSelectedBlockStyleState } = unlock(
				select( blockEditorStore )
			);
			const parents = getBlockParents( clientId );
			return {
				firstParentClientId: parents[ parents.length - 1 ],
				selectedState: getSelectedBlockStyleState( clientId ),
			};
		},
		[ clientId ]
	);

	// Position styles only support viewport states; pseudo states don't apply.
	const isViewportState =
		selectedState?.viewport &&
		selectedState.viewport !== DEFAULT_BLOCK_STYLE_STATE.viewport &&
		( ! selectedState.pseudo ||
			selectedState.pseudo === DEFAULT_BLOCK_STYLE_STATE.pseudo );
	const stateStyle = isViewportState
		? ( getStyleForState( style, selectedState ) as
				PositionBlockStyle | undefined )
		: undefined;
	// Viewport states inherit the default viewport's position type.
	const value = isViewportState
		? ( stateStyle?.position?.type ?? style?.position?.type )
		: style?.position?.type;

	const blockInformation = useBlockDisplayInformation( firstParentClientId );
	const stickyHelpText =
		allowSticky && value === STICKY_OPTION.value && blockInformation
			? sprintf(
					/* translators: %s: the name of the parent block. */
					__(
						'The block will stick to the scrollable area of the parent %s block.'
					),
					blockInformation.title
				)
			: null;

	const options = useMemo( () => {
		const availableOptions: Array< {
			value: string;
			label: string;
			description?: string;
		} > = [ DEFAULT_OPTION ];
		// Display options if they are allowed, or if a block already has a valid value set.
		// This allows for a block to be switched off from a position type that is not allowed.
		if ( allowSticky || value === STICKY_OPTION.value ) {
			availableOptions.push( STICKY_OPTION );
		}
		if ( allowFixed || value === FIXED_OPTION.value ) {
			availableOptions.push( FIXED_OPTION );
		}
		return availableOptions;
	}, [ allowFixed, allowSticky, value ] );

	const onChangeType = ( next: string | null ) => {
		// For now, use a hard-coded `0px` value for the position.
		// `0px` is preferred over `0` as it can be used in `calc()` functions.
		// In the future, it could be useful to allow for an offset value.
		const placementValue = '0px';
		// A viewport state that inherits a bottom edge needs no `top`.
		const inheritsBottom =
			isViewportState &&
			style?.position?.top === undefined &&
			style?.position?.bottom !== undefined;

		if ( isViewportState ) {
			const newStateStyle = {
				...stateStyle,
				position: {
					...stateStyle?.position,
					type: next,
					top:
						( next === 'sticky' || next === 'fixed' ) &&
						! inheritsBottom
							? placementValue
							: undefined,
					bottom: undefined,
				},
			};

			setAttributes( {
				style: setStyleForState( style, selectedState, newStateStyle ),
			} );
			return;
		}

		const newStyle = {
			...style,
			position: {
				...style?.position,
				type: next,
				top:
					next === 'sticky' || next === 'fixed'
						? placementValue
						: undefined,
				bottom: undefined,
			},
		};

		setAttributes( {
			style: cleanEmptyObject( newStyle ),
		} );
	};

	const selectedOption = value
		? options.find( ( option ) => option.value === value ) || DEFAULT_OPTION
		: DEFAULT_OPTION;

	const offset = getPositionSides( {
		...style?.position,
		...stateStyle?.position,
	} );
	const isSticky = value === STICKY_OPTION.value;
	const stickyEdge =
		offset.top === undefined && offset.bottom !== undefined
			? 'bottom'
			: 'top';
	// A viewport state inherits the edge of a positioned default viewport, as
	// an unset side can't remove the inherited one.
	const inheritsPosition =
		isViewportState &&
		VALID_POSITION_TYPES.includes( style?.position?.type );

	// A viewport state goes back to the default viewport's offset. Otherwise
	// reset to `0px`, as the block needs an offset to keep sticking.
	const resetOffset = getPositionSides(
		inheritsPosition
			? style?.position
			: { [ isSticky ? stickyEdge : 'top' ]: '0px' }
	);

	const onChangeOffset = ( next: PositionStyle ) => {
		if ( ! isViewportState ) {
			setAttributes( {
				style: cleanEmptyObject( {
					...style,
					position: { ...style?.position, ...next },
				} ),
			} );
			return;
		}

		// Store only the sides that differ from the default viewport, so the
		// others keep inheriting from it.
		const overrides = Object.fromEntries(
			POSITION_SIDES.map( ( side ) => [
				side,
				next[ side ] === style?.position?.[ side ]
					? undefined
					: next[ side ],
			] )
		);

		setAttributes( {
			style: setStyleForState( style, selectedState, {
				...stateStyle,
				position: { ...stateStyle?.position, ...overrides },
			} ),
		} );
	};

	const onChangeEdge = ( edge: 'top' | 'bottom' ) => {
		const other = edge === 'top' ? 'bottom' : 'top';
		const move = ( position: PositionStyle ) => ( {
			...position,
			[ edge ]: position[ other ] ?? position[ edge ],
			[ other ]: undefined,
		} );

		if ( isViewportState ) {
			onChangeOffset(
				move( {
					...offset,
					[ stickyEdge ]: offset[ stickyEdge ] ?? '0px',
				} )
			);
			return;
		}

		// Viewport offsets follow the default edge, so none sets both.
		const states = Object.fromEntries(
			Object.entries( style )
				.filter( ( [ key ] ) => key.startsWith( '@' ) )
				.map( ( [ key, state ] ) => {
					const { position } = state as PositionBlockStyle;
					return [
						key,
						// A fixed state can use both edges.
						position && position.type !== 'fixed'
							? {
									...( state as PositionBlockStyle ),
									position: move( position ),
								}
							: state,
					];
				} )
		);

		setAttributes( {
			style: cleanEmptyObject( {
				...style,
				...states,
				position: move( {
					...style.position,
					[ stickyEdge ]: offset[ stickyEdge ] ?? '0px',
				} ),
			} ),
		} );
	};

	// Only display position controls if there is at least one option to choose from.
	return options.length > 1 ? (
		<InspectorControls group="position">
			<Stack direction="column" gap="lg">
				<SelectControl
					label={ __( 'Position' ) }
					hideLabelFromVision
					// A `null` description renders nothing.
					description={ stickyHelpText as string | undefined }
					popupWidth="anchor"
					items={ options }
					value={ selectedOption }
					onValueChange={ ( selectedItem ) => {
						// The select has no empty choice.
						onChangeType(
							selectedItem!.value === DEFAULT_OPTION.value
								? ''
								: selectedItem!.value
						);
					} }
				/>
				{ isSticky && ! inheritsPosition && (
					<ToggleGroupControl
						isBlock
						label={ __( 'Stick to' ) }
						value={ stickyEdge }
						onChange={ ( edge ) =>
							onChangeEdge( edge as 'top' | 'bottom' )
						}
					>
						<ToggleGroupControlOption
							value="top"
							label={ _x( 'Top', 'Block position edge' ) }
						/>
						<ToggleGroupControlOption
							value="bottom"
							label={ _x( 'Bottom', 'Block position edge' ) }
						/>
					</ToggleGroupControl>
				) }
				{ VALID_POSITION_TYPES.includes( value ) && (
					<ToolsPanelItem
						label={ __( 'Position offset' ) }
						hasValue={ () =>
							POSITION_SIDES.some(
								( side ) =>
									offset[ side ] !== resetOffset[ side ]
							)
						}
						onDeselect={ () => onChangeOffset( resetOffset ) }
					>
						{ isSticky ? (
							<UnitControl
								label={ __( 'Position offset' ) }
								value={ offset[ stickyEdge ] }
								units={ units }
								onChange={ ( next ) =>
									onChangeOffset( {
										...offset,
										// An empty value would stop the block sticking.
										[ stickyEdge ]: Number.isNaN(
											parseFloat( next ?? '' )
										)
											? '0px'
											: next,
									} )
								}
							/>
						) : (
							<BoxControl
								label={ __( 'Position offset' ) }
								values={ offset }
								onChange={ onChangeOffset }
								units={ units }
								allowReset={ false }
							/>
						) }
					</ToolsPanelItem>
				) }
			</Stack>
		</InspectorControls>
	) : null;
}

export default {
	edit: function Edit( props: BlockSupportEditProps ) {
		const isPositionDisabled = useIsPositionDisabled( props );
		if ( isPositionDisabled ) {
			return null;
		}
		// The block support passes the style attribute among the props.
		return <PositionPanelPure { ...( props as PositionPanelProps ) } />;
	},
	useBlockProps,
	attributeKeys: [ 'style' ],
	hasSupport( name: string ) {
		return hasBlockSupport( name, POSITION_SUPPORT_KEY );
	},
};

// Used for generating the instance ID
const POSITION_BLOCK_PROPS_REFERENCE = {};

function useBlockProps( {
	name,
	style,
}: BlockListBlockFeatureProps & { style?: PositionBlockStyle } ) {
	const hasPositionBlockSupport = hasBlockSupport(
		name,
		POSITION_SUPPORT_KEY
	);
	const isPositionDisabled = useIsPositionDisabled( { name } );
	const allowPositionStyles = hasPositionBlockSupport && ! isPositionDisabled;
	const [ viewportSettings ] = useSettings( 'viewport' );

	const id = useInstanceId( POSITION_BLOCK_PROPS_REFERENCE );

	// Higher specificity to override defaults in editor UI.
	const positionSelector = `.wp-container-${ id }.wp-container-${ id }`;

	// Get CSS string for the current position values, including any
	// responsive viewport state values.
	let css: string | undefined;
	if ( allowPositionStyles ) {
		css = [
			getPositionCSS( {
				selector: positionSelector,
				style,
			} ) || '',
			getResponsivePositionCSS( {
				selector: positionSelector,
				style,
				viewportSettings,
			} ),
			getStickyTemplatePartPositionCSS( {
				selector: positionSelector,
				style,
				viewportSettings,
			} ),
		].join( '' );
	}

	// Attach a `wp-container-` id-based class name, plus an `is-position-*`
	// class for each position type used across the default and viewport
	// states, matching the frontend output.
	const className = clsx(
		allowPositionStyles && !! css ? `wp-container-${ id }` : undefined,
		allowPositionStyles && !! css
			? getPositionTypes( style, viewportSettings ).map(
					( type ) => `is-position-${ type }`
				)
			: undefined
	);

	// An unset CSS string removes the override.
	useStyleOverride( { css: css as string } );

	return { className };
}
