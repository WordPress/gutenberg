import { __, isRTL, sprintf } from '@wordpress/i18n';
import { useDispatch, useSelect } from '@wordpress/data';
import {
	useMemo,
	useCallback,
	useState,
	useRef,
	useEffect,
} from '@wordpress/element';
import {
	Button,
	__experimentalHasSplitBorders as hasSplitBorders,
} from '@wordpress/components';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components -- Intentional early adoption of Menu, matching StateControl.
	Menu,
	Stack,
	Text,
} from '@wordpress/ui';
import { chevronLeft, chevronRight } from '@wordpress/icons';
import { getBlockType, getBlockSupport } from '@wordpress/blocks';
import { __unstableGeneratePreviewStateStyles as generatePreviewStateStyles } from '@wordpress/global-styles-engine';
import Iframe from '../iframe';
import EditorStyles from '../editor-styles';
import transformStyles from '../../utils/transform-styles';
import { useBlockSettings, cleanEmptyObject } from '../../hooks/utils';
import { COLOR_SUPPORT_KEY } from '../../hooks/color';
import useBlockColorContrastWarning from '../../hooks/contrast-checker';
import { store as blockEditorStore } from '../../store';
import { ELEMENT_BY_NAME } from '../../hooks/elements-config';
import StateControl from '../global-styles/state-control';
import StateControlBadges from '../global-styles/state-control-badges';
import {
	default as StylesTypographyPanel,
	useHasTypographyPanel,
} from '../global-styles/typography-panel';
import {
	default as StylesBackgroundPanel,
	useHasBackgroundPanel,
} from '../global-styles/background-panel';
import { BACKGROUND_BLOCK_DEFAULT_VALUES } from '../../hooks/background';
import {
	default as StylesBorderPanel,
	useHasBorderPanel,
} from '../global-styles/border-panel';
import {
	default as StylesDimensionsPanel,
	useHasDimensionsPanel,
} from '../global-styles/dimensions-panel';
import { useSettingsForBlockElement } from '../global-styles/hooks';
import { useResolvedStyle } from '../global-styles/inherited-value-context';
import {
	BlockStyleStateProvider,
	DEFAULT_BLOCK_STYLE_STATE,
} from '../../hooks/block-style-state';
import { setImmutably } from '../../utils/object';
import type { PanelStyle } from '../global-styles/types';
import type { ElementsAttributes } from '../../hooks/types';

// Injected into the isolated preview <Iframe> via <EditorStyles>.
const PREVIEW_CSS = `
	body {
		margin: 0;
		padding: 16px;
		min-height: 80px;
		display: flex;
		align-items: center;
		justify-content: center;
		text-align: center;
		overflow: hidden;
	}
	figure.wp-block-image img.block-editor-element-preview__media {
		display: block;
		width: 100%;
		height: 44px;
		max-height: 44px;
		border-radius: 2px;
		object-fit: cover;
		aspect-ratio: auto;
	}
	figure {
		margin: 0;
		max-width: 160px;
	}
`;

interface ElementPreviewProps {
	element: string;
	stateStyles?: PanelStyle;
}

function ElementPreview( { element, stateStyles }: ElementPreviewProps ) {
	const styles = useSelect(
		( select ) => select( blockEditorStore ).getSettings()?.styles,
		[]
	);

	const stateCSS = useMemo( () => {
		if ( ! stateStyles || Object.keys( stateStyles ).length === 0 ) {
			return '';
		}
		return transformStyles(
			[ { css: generatePreviewStateStyles( stateStyles, element ) } ],
			'.editor-styles-wrapper'
		).join( '' );
	}, [ stateStyles, element ] );

	const editorStyles = useMemo(
		() => [
			...( styles ?? [] ),
			{ css: PREVIEW_CSS },
			...( stateCSS ? [ { css: stateCSS } ] : [] ),
		],
		[ styles, stateCSS ]
	);

	const imageUrl = getBlockType( 'core/image' )?.example?.attributes?.url as
		string | undefined;

	let sample;
	switch ( element ) {
		case 'button':
			sample = (
				<button className="wp-element-button" type="button">
					{ __( 'Call to action' ) }
				</button>
			);
			break;
		case 'caption':
			sample = (
				<figure className="wp-block-image">
					{ imageUrl && (
						<img
							className="block-editor-element-preview__media"
							src={ imageUrl }
							alt=""
						/>
					) }
					<figcaption className="wp-element-caption">
						{ __( 'A caption for the image above' ) }
					</figcaption>
				</figure>
			);
			break;
		case 'link':
			sample = <a href="#anchor">{ __( 'A link' ) }</a>;
			break;
		case 'heading':
			sample = <h2>{ __( 'Aa' ) }</h2>;
			break;
		default: {
			const Tag = ( /^h[1-6]$/.test( element ) ? element : 'p' ) as
				'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'p';
			sample = <Tag>{ __( 'Aa' ) }</Tag>;
		}
	}

	return (
		<div
			className="block-editor-element-preview"
			data-testid="element-preview"
			aria-hidden="true"
		>
			<Iframe title="" tabIndex={ -1 } readonly>
				<EditorStyles styles={ editorStyles } />
				{ sample }
			</Iframe>
		</div>
	);
}

type BorderBoxValue = Parameters< typeof hasSplitBorders >[ 0 ];

interface BorderSideStyle {
	color?: string;
	style?: string;
	width?: string;
}

interface SplitBorderStyle {
	top?: BorderSideStyle;
	right?: BorderSideStyle;
	bottom?: BorderSideStyle;
	left?: BorderSideStyle;
	radius?: NonNullable< PanelStyle[ 'border' ] >[ 'radius' ];
}

type BorderValue = ( BorderSideStyle & SplitBorderStyle ) | undefined;

function applyFallbackStyle( border: BorderSideStyle | undefined ) {
	if ( ! border ) {
		return border;
	}

	const hasColorOrWidth = border.color || border.width;

	if ( ! border.style && hasColorOrWidth ) {
		return { ...border, style: 'solid' };
	}

	if ( border.style && ! hasColorOrWidth ) {
		return undefined;
	}

	return border;
}

function applyAllFallbackStyles( border: BorderValue ) {
	if ( ! border ) {
		return border;
	}

	if ( hasSplitBorders( border as BorderBoxValue ) ) {
		return {
			top: applyFallbackStyle( border.top ),
			right: applyFallbackStyle( border.right ),
			bottom: applyFallbackStyle( border.bottom ),
			left: applyFallbackStyle( border.left ),
		};
	}

	return applyFallbackStyle( border );
}

function normalizeBorderStyle( newStyle: PanelStyle ): PanelStyle {
	if ( ! newStyle?.border ) {
		return newStyle;
	}

	const { radius, ...newBorder } = newStyle.border as BorderSideStyle &
		SplitBorderStyle;
	const border = applyAllFallbackStyles( newBorder );
	const updatedBorder = ! hasSplitBorders( border as BorderBoxValue )
		? {
				top: border,
				right: border,
				bottom: border,
				left: border,
			}
		: {
				color: null,
				style: null,
				width: null,
				...border,
			};

	return {
		...newStyle,
		border: {
			...updatedBorder,
			radius,
		} as PanelStyle[ 'border' ],
	};
}

function isPlainObject( value: unknown ): value is Record< string, unknown > {
	return (
		typeof value === 'object' && value !== null && ! Array.isArray( value )
	);
}

function stripPseudoStates(
	style: Record< string, unknown > | undefined
): PanelStyle | undefined {
	if ( ! style ) {
		return undefined;
	}
	const result: Record< string, unknown > = {};
	for ( const [ key, value ] of Object.entries( style ) ) {
		if ( ! key.startsWith( ':' ) ) {
			result[ key ] = value;
		}
	}
	return result as PanelStyle;
}

function deepMergeStyles(
	base: Record< string, unknown > | undefined,
	override: Record< string, unknown > | undefined
): PanelStyle | undefined {
	if ( ! base ) {
		return override as PanelStyle | undefined;
	}
	if ( ! override ) {
		return base as PanelStyle;
	}
	const result: Record< string, unknown > = { ...base };
	for ( const [ key, overrideVal ] of Object.entries( override ) ) {
		const baseVal = result[ key ];
		if ( isPlainObject( baseVal ) && isPlainObject( overrideVal ) ) {
			result[ key ] = deepMergeStyles( baseVal, overrideVal );
		} else if ( overrideVal !== undefined ) {
			result[ key ] = overrideVal;
		}
	}
	return result as PanelStyle;
}

export function ElementScreen( {
	blockName,
	clientId,
	element,
	onBack,
}: {
	blockName: string;
	clientId: string;
	element: string;
	onBack: () => void;
} ) {
	const { updateBlockAttributes } = useDispatch( blockEditorStore );
	const headingRef = useRef< HTMLHeadingElement >( null );

	const [ pseudoState, setPseudoState ] = useState< string >( 'default' );

	useEffect( () => {
		if ( ! element ) {
			return;
		}
		headingRef.current?.focus( { preventScroll: true } );
	}, [ element ] );

	const pseudoStates = useMemo( () => {
		if ( element === 'link' || element === 'button' ) {
			return [
				{ value: ':hover', label: __( 'Hover' ) },
				{ value: ':focus', label: __( 'Focus' ) },
				{ value: ':focus-visible', label: __( 'Focus-visible' ) },
				{ value: ':active', label: __( 'Active' ) },
			];
		}
		return [];
	}, [ element ] );

	const { style, className } = useSelect(
		( select ) => {
			const attributes = select( blockEditorStore ).getBlockAttributes(
				clientId
			) as ElementsAttributes | null;
			return {
				style: attributes?.style,
				className: attributes?.className,
			};
		},
		[ clientId ]
	);

	const baseSettings = useBlockSettings( blockName );
	const blockScopedSettings = useSettingsForBlockElement(
		baseSettings,
		blockName
	);
	const elementSettings = useSettingsForBlockElement(
		blockScopedSettings,
		undefined,
		element
	);

	const hasTypographyPanel = useHasTypographyPanel( elementSettings );
	const hasBackgroundPanel = useHasBackgroundPanel( elementSettings );
	const hasBorderPanel = useHasBorderPanel( elementSettings );
	const hasDimensionsPanel = useHasDimensionsPanel( elementSettings );

	const isPseudo = pseudoState !== 'default';
	const enableContrastChecking =
		element === 'link' &&
		! isPseudo &&
		!! style?.elements?.link?.color?.text &&
		!! elementSettings?.color?.text &&
		false !==
			getBlockSupport( blockName, [
				COLOR_SUPPORT_KEY,
				'enableContrastChecker',
			] );

	const contrastWarning = useBlockColorContrastWarning( {
		clientId,
		name: blockName,
		enabled: !! enableContrastChecking,
		checkTextColor: false,
		messageOverride: __(
			'This link color has poor contrast against the background. Consider increasing contrast.'
		),
	} );

	const { value: fullInheritedStyle } = useResolvedStyle(
		blockName,
		className
	);
	const inheritedElementStyle = element
		? fullInheritedStyle?.elements?.[ element ]
		: undefined;
	const rawElementStyle = element ? style?.elements?.[ element ] : undefined;

	const defaultInheritedElementStyle = useMemo(
		() => stripPseudoStates( inheritedElementStyle ),
		[ inheritedElementStyle ]
	);
	const defaultRawElementStyle = useMemo(
		() => stripPseudoStates( rawElementStyle ),
		[ rawElementStyle ]
	);
	const activeStyle = (
		isPseudo ? rawElementStyle?.[ pseudoState ] : defaultRawElementStyle
	) as PanelStyle | undefined;
	const activeInheritedStyle = useMemo( () => {
		if ( ! isPseudo ) {
			return defaultInheritedElementStyle;
		}
		const inheritedPseudoStyle = inheritedElementStyle?.[ pseudoState ] as
			Record< string, unknown > | undefined;
		return deepMergeStyles(
			deepMergeStyles(
				defaultInheritedElementStyle,
				inheritedPseudoStyle
			),
			defaultRawElementStyle
		);
	}, [
		isPseudo,
		pseudoState,
		inheritedElementStyle,
		defaultInheritedElementStyle,
		defaultRawElementStyle,
	] );

	const onActiveStyleChange = useCallback(
		( newActiveStyle: PanelStyle ) => {
			if ( ! element ) {
				return;
			}
			const { elements: _ignoredElements, ...sanitizedActiveStyle } =
				( newActiveStyle || {} ) as PanelStyle & {
					elements?: unknown;
				};
			let updatedTargetStyle: Record< string, any >;
			if ( pseudoState !== 'default' ) {
				const cleanedState = cleanEmptyObject( sanitizedActiveStyle );
				if ( cleanedState ) {
					updatedTargetStyle = {
						...rawElementStyle,
						[ pseudoState ]: cleanedState,
					};
				} else {
					const { [ pseudoState ]: _, ...rest } =
						rawElementStyle || {};
					updatedTargetStyle = rest;
				}
			} else {
				const pseudoEntries: Record< string, any > = {};
				if ( rawElementStyle ) {
					for ( const key of Object.keys( rawElementStyle ) ) {
						if ( key.startsWith( ':' ) ) {
							pseudoEntries[ key ] = rawElementStyle[ key ];
						}
					}
				}
				updatedTargetStyle = {
					...sanitizedActiveStyle,
					...pseudoEntries,
				};
			}

			const newStyle = setImmutably(
				style || {},
				[ 'elements', element ],
				cleanEmptyObject( updatedTargetStyle )
			);
			updateBlockAttributes( clientId, {
				style: cleanEmptyObject( newStyle ),
			} );
		},
		[
			element,
			pseudoState,
			rawElementStyle,
			style,
			clientId,
			updateBlockAttributes,
		]
	);

	const onChangeBorders = useCallback(
		( newStyle: PanelStyle ) =>
			onActiveStyleChange( normalizeBorderStyle( newStyle ) ),
		[ onActiveStyleChange ]
	);

	const previewStyles = useMemo(
		() =>
			deepMergeStyles(
				activeInheritedStyle,
				stripPseudoStates( activeStyle )
			),
		[ activeInheritedStyle, activeStyle ]
	);

	const onResetElement = useCallback( () => {
		if ( ! style?.elements?.[ element ] ) {
			return;
		}
		if ( isPseudo ) {
			if ( ! rawElementStyle?.[ pseudoState ] ) {
				return;
			}
			const { [ pseudoState ]: _, ...restElementStyle } = rawElementStyle;
			const newElements = { ...style.elements };
			const cleanedElement = cleanEmptyObject( restElementStyle ) as
				NonNullable< typeof style.elements >[ string ] | undefined;
			if ( cleanedElement ) {
				newElements[ element ] = cleanedElement;
			} else {
				delete newElements[ element ];
			}
			const newStyle = cleanEmptyObject( {
				...style,
				elements: cleanEmptyObject( newElements ),
			} );
			updateBlockAttributes( clientId, { style: newStyle } );
			return;
		}
		const newElements = { ...style.elements };
		delete newElements[ element ];
		const newStyle = cleanEmptyObject( {
			...style,
			elements: cleanEmptyObject( newElements ),
		} );
		updateBlockAttributes( clientId, { style: newStyle } );
	}, [
		clientId,
		element,
		isPseudo,
		pseudoState,
		rawElementStyle,
		style,
		updateBlockAttributes,
	] );

	if ( ! element ) {
		return null;
	}

	const hasElementStyle = Boolean( cleanEmptyObject( rawElementStyle ) );
	const canReset = isPseudo
		? Boolean( cleanEmptyObject( activeStyle ) )
		: hasElementStyle;

	const elementDef = ELEMENT_BY_NAME[ element ];
	const title = elementDef?.label || element;
	const description = elementDef?.description;
	const activePseudoState = pseudoStates.find(
		( state ) => state.value === pseudoState
	);
	const resetLabel = activePseudoState
		? sprintf(
				/* translators: %s: pseudo-state label, e.g. "Hover". */
				__( 'Reset %s styles' ),
				activePseudoState.label
			)
		: __( 'Reset all styles' );

	return (
		<BlockStyleStateProvider value={ DEFAULT_BLOCK_STYLE_STATE }>
			<div
				data-testid="elements-drilldown-screen"
				className="block-editor-elements-drilldown-screen"
			>
				<div className="block-editor-elements-drilldown-header">
					<Stack
						direction="row"
						gap="sm"
						align="center"
						justify="space-between"
					>
						<Stack
							direction="row"
							gap="sm"
							align="center"
							justify="flex-start"
						>
							<Button
								icon={ isRTL() ? chevronRight : chevronLeft }
								size="small"
								label={ __( 'Back' ) }
								onClick={ onBack }
							/>
							<h2
								ref={ headingRef }
								tabIndex={ -1 }
								className="block-editor-elements-drilldown-header__title"
							>
								{ title }
							</h2>
						</Stack>
						{ pseudoStates.length > 0 && (
							<StateControl
								pseudoStates={ pseudoStates }
								pseudoStateValue={ pseudoState }
								onChangePseudoState={ setPseudoState }
								popoverProps={ {
									placement: 'bottom-end',
								} }
							>
								<Menu.Item
									disabled={ ! canReset }
									onClick={ onResetElement }
								>
									<Menu.ItemLabel>
										{ resetLabel }
									</Menu.ItemLabel>
								</Menu.Item>
							</StateControl>
						) }
					</Stack>
					{ pseudoStates.length > 0 && (
						<StateControlBadges
							pseudoStates={ pseudoStates }
							pseudoStateValue={ pseudoState }
						/>
					) }
					{ description && (
						<Text
							render={ <p /> }
							variant="body-md"
							className="block-editor-elements-drilldown-description"
						>
							{ description }
						</Text>
					) }
				</div>
				<ElementPreview
					element={ element }
					stateStyles={ previewStyles }
				/>
				<hr className="block-editor-elements-drilldown-divider" />
				{ hasTypographyPanel && (
					<StylesTypographyPanel
						value={ activeStyle }
						inheritedValue={ activeInheritedStyle }
						onChange={ onActiveStyleChange }
						settings={ elementSettings }
						contrastWarning={ contrastWarning }
						panelId={ `${ clientId }-${ element }-typography` }
					/>
				) }
				{ hasBackgroundPanel && (
					<StylesBackgroundPanel
						value={ activeStyle }
						inheritedValue={ activeInheritedStyle }
						onChange={ onActiveStyleChange }
						settings={ elementSettings }
						defaultValues={ BACKGROUND_BLOCK_DEFAULT_VALUES }
						panelId={ `${ clientId }-${ element }-background` }
					/>
				) }
				{ hasBorderPanel && (
					<StylesBorderPanel
						value={ activeStyle }
						inheritedValue={ activeInheritedStyle }
						onChange={ onChangeBorders }
						settings={ elementSettings }
						panelId={ `${ clientId }-${ element }-border` }
					/>
				) }
				{ hasDimensionsPanel && (
					<StylesDimensionsPanel
						value={ activeStyle }
						inheritedValue={ activeInheritedStyle }
						onChange={ onActiveStyleChange }
						settings={ elementSettings }
						panelId={ `${ clientId }-${ element }-dimensions` }
					/>
				) }
			</div>
		</BlockStyleStateProvider>
	);
}
