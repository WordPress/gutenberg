import { getBlockSupport } from '@wordpress/blocks';
import { useMemo, useCallback } from '@wordpress/element';
import { useSelect, useDispatch } from '@wordpress/data';
import { __, isRTL } from '@wordpress/i18n';
import {
	__experimentalItem as Item,
	__experimentalItemGroup as ItemGroup,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
import { Stack } from '@wordpress/ui';
import { Icon, chevronLeft, chevronRight, link } from '@wordpress/icons';
import {
	useHasColorPanel,
	default as StylesColorPanel,
} from '../components/global-styles/color-panel';
import { useResolvedStyle } from '../components/global-styles/inherited-value-context';
import InspectorControls from '../components/inspector-controls';
import { getScrollableContainer } from '../components/block-inspector/use-element-drilldown';
import { cleanEmptyObject, useBlockSettings } from './utils';
import { store as blockEditorStore } from '../store';
import { unlock } from '../lock-unlock';
import { COLOR_SUPPORT_KEY } from './color';
import useBlockColorContrastWarning from './contrast-checker';
import {
	BASE_ELEMENTS,
	HEADING_LEVELS,
	ELEMENT_BY_NAME,
} from './elements-config';
import {
	getStyleForState,
	isDefaultBlockStyleState,
	setStyleForState,
	useBlockStyleState,
} from './block-style-state';
import type {
	PanelStyle,
	StyleSettings,
} from '../components/global-styles/types';
import type {
	BlockStyle,
	ElementsAttributes,
	ElementsEditProps,
	ResetAllFilter,
	StyleInspectorControlProps,
} from './types';

export interface BlockElementsPanelProps {
	clientId: string;
	name: string;
	settings?: StyleSettings;
}

function useAvailableElements(
	clientId: string,
	name: string,
	settings?: StyleSettings
) {
	const blockSettings = useBlockSettings( name );
	const effectiveSettings = settings || blockSettings;
	const { updateBlockAttributes } = useDispatch( blockEditorStore );

	const style = useSelect(
		( select ) => {
			const attributes = select( blockEditorStore ).getBlockAttributes(
				clientId
			) as ElementsAttributes | null;
			return attributes?.style;
		},
		[ clientId ]
	);

	const hasNonEmptyElementStyle = useCallback(
		( elementName: string ) => {
			const elementStyle = style?.elements?.[ elementName ];
			if ( ! elementStyle || typeof elementStyle !== 'object' ) {
				return false;
			}
			const cleaned = cleanEmptyObject( elementStyle );
			return !! cleaned && Object.keys( cleaned ).length > 0;
		},
		[ style ]
	);

	const clearElementStyle = useCallback(
		( elementName: string ) => {
			if ( ! style?.elements?.[ elementName ] ) {
				return;
			}
			const newElements = { ...style.elements };
			delete newElements[ elementName ];
			const newStyle = cleanEmptyObject( {
				...style,
				elements: cleanEmptyObject( newElements ),
			} );
			updateBlockAttributes( clientId, { style: newStyle } );
		},
		[ clientId, style, updateBlockAttributes ]
	);

	const availableElements = useMemo( () => {
		const items: Array< {
			name: string;
			label: string;
			isShownByDefault: boolean;
		} > = [];

		const supportsHeading =
			( !! effectiveSettings?.color?.heading &&
				!! getBlockSupport( name, [ 'color', 'heading' ] ) ) ||
			hasNonEmptyElementStyle( 'heading' ) ||
			HEADING_LEVELS.some( ( h ) => hasNonEmptyElementStyle( h.name ) );

		for ( const el of BASE_ELEMENTS ) {
			const hasSetting = !! effectiveSettings?.color?.[ el.name ];
			const hasSupport = !! getBlockSupport( name, [ 'color', el.name ] );
			const hasStyle = hasNonEmptyElementStyle( el.name );
			if ( ( hasSupport && hasSetting ) || hasStyle ) {
				items.push( el );
			}
		}

		if ( supportsHeading ) {
			for ( const h of HEADING_LEVELS ) {
				items.push( {
					name: h.name,
					label: h.label,
					isShownByDefault: false,
				} );
			}
		}

		return items;
	}, [ effectiveSettings, hasNonEmptyElementStyle, name ] );

	return {
		availableElements,
		hasNonEmptyElementStyle,
		clearElementStyle,
	};
}

export function BlockElementsPanel( {
	clientId,
	name,
	settings,
}: BlockElementsPanelProps ) {
	const { setInspectedElement } = unlock( useDispatch( blockEditorStore ) );
	const { availableElements, hasNonEmptyElementStyle, clearElementStyle } =
		useAvailableElements( clientId, name, settings );

	return availableElements.length ? (
		<ItemGroup
			isBordered
			isSeparated
			className="block-editor-elements-panel__item-group"
		>
			{ availableElements.map(
				( { name: elementName, label, isShownByDefault } ) => {
					const icon = ELEMENT_BY_NAME[ elementName ]?.icon || link;
					return (
						<ToolsPanelItem
							key={ elementName }
							hasValue={ () =>
								hasNonEmptyElementStyle( elementName )
							}
							label={ label }
							onDeselect={ () =>
								clearElementStyle( elementName )
							}
							isShownByDefault={ isShownByDefault }
							panelId={ clientId }
						>
							<Item
								onClick={ (
									event: React.MouseEvent< HTMLElement >
								) => {
									const container = getScrollableContainer(
										event.currentTarget
									);
									const scrollTop = container
										? container.scrollTop
										: 0;
									setInspectedElement(
										clientId,
										elementName,
										scrollTop
									);
								} }
								data-element={ elementName }
								className="block-editor-elements-panel__button"
							>
								<Stack
									direction="row"
									align="center"
									justify="space-between"
								>
									<Stack
										direction="row"
										align="center"
										gap="sm"
									>
										<Icon icon={ icon } />
										<span>{ label }</span>
									</Stack>
									<Icon
										icon={
											isRTL() ? chevronLeft : chevronRight
										}
									/>
								</Stack>
							</Item>
						</ToolsPanelItem>
					);
				}
			) }
		</ItemGroup>
	) : null;
}

function resetElementsFilter( attributes: { style?: BlockStyle } ) {
	const { style } = attributes;
	if ( ! style?.elements ) {
		return attributes;
	}
	const { elements: _, ...restStyle } = style;
	return {
		...attributes,
		style: cleanEmptyObject( restStyle ) as BlockStyle | undefined,
	};
}

function ElementsInspectorControl( {
	clientId,
	name,
	settings,
}: BlockElementsPanelProps ) {
	const { availableElements } = useAvailableElements(
		clientId,
		name,
		settings
	);
	if ( ! availableElements.length ) {
		return null;
	}
	return (
		<InspectorControls
			group="elements"
			resetAllFilter={ resetElementsFilter }
		>
			<BlockElementsPanel
				clientId={ clientId }
				name={ name }
				settings={ settings }
			/>
		</InspectorControls>
	);
}

function ElementsStateInspectorControl( {
	children,
	resetAllFilter,
}: StyleInspectorControlProps ) {
	const attributesResetAllFilter = useCallback(
		( attributes: { style?: PanelStyle } ) => {
			const updatedStyle = resetAllFilter( attributes.style );
			return {
				...attributes,
				style: cleanEmptyObject( updatedStyle ),
			};
		},
		[ resetAllFilter ]
	);

	return (
		<InspectorControls
			group="elements"
			resetAllFilter={ attributesResetAllFilter as ResetAllFilter }
		>
			{ children }
		</InspectorControls>
	);
}

export function ElementsEdit( {
	clientId,
	name,
	setAttributes,
	settings,
	asWrapper,
	label,
	defaultControls,
}: ElementsEditProps ) {
	const selectedState = useBlockStyleState();

	// In the default block state without a custom wrapper (e.g. SectionStyleControls), render the drill down element list inside the `elements` InspectorControls group.
	// When editing a non default block style state or responsive viewport, preserve the inline StylesColorPanel controls so state scoped element colors keep working.
	if ( ! asWrapper && isDefaultBlockStyleState( selectedState ) ) {
		return (
			<ElementsInspectorControl
				clientId={ clientId }
				name={ name }
				settings={ settings }
			/>
		);
	}

	return (
		<ElementsEditInner
			clientId={ clientId }
			name={ name }
			setAttributes={ setAttributes }
			settings={ settings }
			asWrapper={ asWrapper || ElementsStateInspectorControl }
			label={ label }
			defaultControls={ defaultControls }
		/>
	);
}

function ElementsEditInner( {
	clientId,
	name,
	setAttributes,
	settings,
	asWrapper,
	label,
	defaultControls,
}: ElementsEditProps ) {
	const selectedState = useBlockStyleState();
	const isEnabled = useHasColorPanel( settings );

	const { style, className }: ElementsAttributes = useSelect(
		( select ) => {
			if ( ! isEnabled ) {
				return {};
			}
			// The block's attributes hold its element styles.
			const attributes = select( blockEditorStore ).getBlockAttributes(
				clientId
			) as ElementsAttributes | null;
			return {
				style: attributes?.style,
				className: attributes?.className,
			};
		},
		[ clientId, isEnabled ]
	);

	const { value: inheritedValue } = useResolvedStyle(
		name,
		className,
		selectedState
	);

	const isStateSelected = ! isDefaultBlockStyleState( selectedState );

	const value = useMemo( () => {
		if ( isStateSelected ) {
			// The state styles have the shape of the block styles.
			return getStyleForState( style, selectedState ) as
				PanelStyle | undefined;
		}
		return style;
	}, [ isStateSelected, selectedState, style ] );

	const onChange = isStateSelected
		? ( newStyle: PanelStyle ) => {
				setAttributes( {
					style: setStyleForState( style, selectedState, newStyle ),
				} );
			}
		: ( newStyle: PanelStyle ) => {
				setAttributes( { style: cleanEmptyObject( newStyle ) } );
			};

	// Text and background color failures are reported by the Typography and
	// Background panels, which own those selections.
	const enableContrastChecking =
		!! value?.elements?.link?.color?.text &&
		settings?.color?.link &&
		false !==
			getBlockSupport( name, [
				COLOR_SUPPORT_KEY,
				'enableContrastChecker',
			] );

	const contrastWarning = useBlockColorContrastWarning( {
		clientId,
		name,
		enabled: !! enableContrastChecking,
		checkTextColor: false,
		messageOverride: __(
			'This link color has poor contrast against the background. Consider increasing contrast.'
		),
	} );

	if ( ! isEnabled ) {
		return null;
	}

	defaultControls = defaultControls
		? defaultControls
		: // The default controls map control names to whether they show.
			( getBlockSupport( name, [
				COLOR_SUPPORT_KEY,
				'__experimentalDefaultControls',
			] ) as Record< string, boolean > | undefined );

	return (
		<StylesColorPanel
			as={ asWrapper }
			panelId={ clientId }
			settings={ settings }
			value={ value }
			onChange={ onChange }
			defaultControls={ defaultControls }
			label={ label }
			contrastWarning={ contrastWarning }
			inheritedValue={ inheritedValue }
		/>
	);
}
