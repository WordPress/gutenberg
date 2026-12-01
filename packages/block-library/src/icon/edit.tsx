import clsx from 'clsx';
import { __, sprintf } from '@wordpress/i18n';
import {
	DropdownMenu,
	TextControl,
	ToolbarButton,
	__experimentalToolsPanel as ToolsPanel,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
import {
	flipHorizontal as flipHorizontalIcon,
	flipVertical as flipVerticalIcon,
	rotateRight,
} from '@wordpress/icons';
import {
	BlockControls,
	InspectorControls,
	useBlockProps,
	useBlockEditingMode,
	__experimentalUseColorProps as useColorProps,
	useBackgroundProps,
	__experimentalUseBorderProps as useBorderProps,
	__experimentalGetShadowClassesAndStyles as useShadowProps,
	__experimentalGetSpacingClassesAndStyles as useSpacingProps,
	getDimensionsClassesAndStyles as useDimensionsProps,
} from '@wordpress/block-editor';
import type { BlockEditProps } from '@wordpress/blocks';
import { getBlockBindingsSource } from '@wordpress/blocks';
import { useCallback, useState } from '@wordpress/element';
import { SVG, Rect, Path } from '@wordpress/primitives';
import { useSelect } from '@wordpress/data';
import { store as coreDataStore } from '@wordpress/core-data';
import { useToolsPanelDropdownMenuProps } from '../utils/hooks';
import HtmlRenderer from '../utils/html-renderer';
import { CustomInserterModal } from './components';
import type { IconAttributes, IconRecord } from './types';

// Matches the icon name pattern accepted by /wp/v2/icons/<name> REST route.
const ICON_NAME_REGEX =
	/^[a-z0-9](?:[a-z0-9_-]*[a-z0-9])?\/[a-z0-9](?:[a-z0-9_-]*[a-z0-9])?$/;

const IconPlaceholder = ( {
	className,
	style,
}: {
	className?: string;
	style?: React.CSSProperties;
} ) => (
	<SVG
		xmlns="http://www.w3.org/2000/svg"
		viewBox="0 0 60 60"
		preserveAspectRatio="none"
		fill="none"
		aria-hidden="true"
		className={ clsx( 'wp-block-icon__placeholder', className ) }
		style={ style }
	>
		<Rect width="60" height="60" fill="currentColor" fillOpacity={ 0.1 } />
		<Path
			vectorEffect="non-scaling-stroke"
			stroke="currentColor"
			strokeOpacity={ 0.25 }
			d="M60 60 0 0"
		/>
	</SVG>
);

export function Edit( {
	attributes,
	setAttributes,
	isSelected,
	context,
}: BlockEditProps< IconAttributes > & {
	context: Record< string, unknown >;
} ) {
	const {
		icon,
		ariaLabel,
		flipHorizontal,
		flipVertical,
		rotation,
		metadata,
	} = attributes;

	const [ isInserterOpen, setInserterOpen ] = useState( false );

	// Stable so the memoized icon grid items don't re-render.
	const onChangeIcon = useCallback(
		( name: string ) => {
			setAttributes( { icon: name } );
			setInserterOpen( false );
		},
		[ setAttributes ]
	);

	const isContentOnlyMode = useBlockEditingMode() === 'contentOnly';
	const { isIconBindingReadOnly = false, iconBindingReadOnlyMessage } =
		useSelect(
			( select ) => {
				if ( ! isSelected ) {
					return {};
				}

				const iconBinding = metadata?.bindings?.icon;
				const blockBindingsSource = iconBinding?.source
					? getBlockBindingsSource( iconBinding.source )
					: undefined;

				return {
					isIconBindingReadOnly:
						!! iconBinding &&
						! blockBindingsSource?.canUserEditValue?.( {
							select,
							context,
							args: iconBinding.args,
						} ),
					iconBindingReadOnlyMessage: blockBindingsSource?.label
						? sprintf(
								/* translators: %s: Label of the bindings source. */
								__( 'Connected to %s' ),
								blockBindingsSource.label
							)
						: __( 'Connected to dynamic data' ),
				};
			},
			[ context, isSelected, metadata?.bindings?.icon ]
		);

	const colorProps = useColorProps( attributes );
	const backgroundProps = useBackgroundProps( attributes );
	// Only padding is applied to the inner SVG element, matching the front
	// end. The margin support is serialized to the block wrapper instead.
	const spacingProps = useSpacingProps( {
		style: {
			spacing: {
				padding: attributes.style?.spacing?.padding,
			},
		},
	} as Parameters< typeof useSpacingProps >[ 0 ] );
	const borderProps = useBorderProps( attributes );
	const shadowProps = useShadowProps( attributes );
	const dimensionsProps = useDimensionsProps( attributes );

	const selectedIcon = useSelect(
		( select ) => {
			if ( typeof icon !== 'string' || ! ICON_NAME_REGEX.test( icon ) ) {
				return null;
			}
			return select( coreDataStore ).getEntityRecord(
				'root',
				'icon',
				icon
			) as IconRecord | null | undefined;
		},
		[ icon ]
	);

	const iconToDisplay = selectedIcon?.content || '';

	const flipClasses = {
		'is-flip-horizontal': flipHorizontal,
		'is-flip-vertical': flipVertical,
	};

	const rotationStyle = rotation ? { rotate: `${ rotation }deg` } : {};
	const iconToolbarButtonLabel = icon ? __( 'Replace' ) : __( 'Choose icon' );

	const blockControls = (
		<>
			{ icon && (
				<BlockControls group="block">
					<ToolbarButton
						icon={ flipHorizontalIcon }
						label={ __( 'Flip horizontal' ) }
						isPressed={ flipHorizontal }
						onClick={ () =>
							setAttributes( {
								flipHorizontal: ! flipHorizontal,
							} )
						}
					/>
					<ToolbarButton
						icon={ flipVerticalIcon }
						label={ __( 'Flip vertical' ) }
						isPressed={ flipVertical }
						onClick={ () =>
							setAttributes( {
								flipVertical: ! flipVertical,
							} )
						}
					/>
					<ToolbarButton
						icon={ rotateRight }
						label={ __( 'Rotate' ) }
						onClick={ () =>
							setAttributes( {
								rotation: ( ( rotation || 0 ) + 90 ) % 360,
							} )
						}
					/>
				</BlockControls>
			) }
			<BlockControls group="other">
				<ToolbarButton
					disabled={ isIconBindingReadOnly }
					label={
						isIconBindingReadOnly
							? iconBindingReadOnlyMessage
							: undefined
					}
					showTooltip={ isIconBindingReadOnly }
					aria-label={
						isIconBindingReadOnly
							? iconToolbarButtonLabel
							: undefined
					}
					onClick={ () => {
						setInserterOpen( true );
					} }
				>
					{ iconToolbarButtonLabel }
				</ToolbarButton>
				{ isContentOnlyMode && icon && (
					// Add some extra controls for content attributes when content only mode is active.
					// With content only mode active, the inspector is hidden, so users need another way
					// to edit these attributes.
					// @ts-expect-error `label` is omitted when `text` is provided.
					<DropdownMenu
						icon={ '' as unknown as undefined }
						toggleProps={ {
							as: ToolbarButton,
						} }
						popoverProps={ {
							className: 'is-alternate',
						} }
						text={ __( 'Label' ) }
					>
						{ () => (
							<TextControl
								className="wp-block-icon__toolbar-content"
								label={ __( 'Label' ) }
								value={ ariaLabel || '' }
								onChange={ ( value ) =>
									setAttributes( {
										ariaLabel: value,
									} )
								}
								help={ __(
									'Briefly describe the icon to help screen reader users. Leave blank for decorative icons.'
								) }
							/>
						) }
					</DropdownMenu>
				) }
			</BlockControls>
		</>
	);
	const dropdownMenuProps = useToolsPanelDropdownMenuProps();
	const inspectorControls = icon && (
		<>
			<InspectorControls group="settings">
				<ToolsPanel
					label={ __( 'Settings' ) }
					resetAll={ () =>
						setAttributes( {
							ariaLabel: undefined,
						} )
					}
					dropdownMenuProps={ dropdownMenuProps }
				>
					<ToolsPanelItem
						label={ __( 'Label' ) }
						isShownByDefault
						hasValue={ () => !! ariaLabel }
						onDeselect={ () =>
							setAttributes( { ariaLabel: undefined } )
						}
					>
						<TextControl
							label={ __( 'Label' ) }
							help={ __(
								'Briefly describe the icon to help screen reader users. Leave blank for decorative icons.'
							) }
							value={ ariaLabel || '' }
							onChange={ ( value ) =>
								setAttributes( { ariaLabel: value } )
							}
						/>
					</ToolsPanelItem>
				</ToolsPanel>
			</InspectorControls>
		</>
	);

	return (
		<>
			{ blockControls }
			{ inspectorControls }
			<div { ...useBlockProps() }>
				{ iconToDisplay ? (
					<HtmlRenderer
						html={ iconToDisplay }
						wrapperProps={ {
							className: clsx(
								colorProps.className,
								backgroundProps.className,
								borderProps.className,
								( spacingProps as { className?: string } )
									.className,
								dimensionsProps.className,
								flipClasses
							),
							style: {
								...( colorProps.style as React.CSSProperties ),
								...( backgroundProps.style as React.CSSProperties ),
								...( borderProps.style as React.CSSProperties ),
								...( shadowProps.style as React.CSSProperties ),
								...( spacingProps.style as React.CSSProperties ),
								...( dimensionsProps.style as React.CSSProperties ),
								...rotationStyle,
							},
						} }
					/>
				) : (
					<IconPlaceholder
						className={ clsx(
							borderProps.className,
							( spacingProps as { className?: string } )
								.className,
							dimensionsProps.className,
							flipClasses
						) }
						style={ {
							...( borderProps.style as React.CSSProperties ),
							...( shadowProps.style as React.CSSProperties ),
							...( spacingProps.style as React.CSSProperties ),
							...( dimensionsProps.style as React.CSSProperties ),
							...rotationStyle,
							height: 'auto',
						} }
					/>
				) }
			</div>
			{ isInserterOpen && (
				<CustomInserterModal
					onClose={ () => setInserterOpen( false ) }
					value={ attributes.icon }
					onChange={ onChangeIcon }
				/>
			) }
		</>
	);
}

export default Edit;
