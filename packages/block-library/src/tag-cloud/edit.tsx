import {
	Flex,
	FlexItem,
	ToggleControl,
	Spinner as WCSpinner,
	RangeControl,
	__experimentalUnitControl as UnitControl,
	__experimentalUseCustomUnits as useCustomUnits,
	__experimentalParseQuantityAndUnitFromRawValue as parseQuantityAndUnitFromRawValue,
	__experimentalToolsPanel as ToolsPanel,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';
import {
	InspectorControls,
	useBlockProps,
	useSettings,
	privateApis as blockEditorPrivateApis,
} from '@wordpress/block-editor';
import { store as coreStore } from '@wordpress/core-data';
import { useServerSideRender } from '@wordpress/server-side-render';
import { useDisabled } from '@wordpress/compose';
import { SelectControl } from '@wordpress/ui';
import type { BlockEditProps } from '@wordpress/blocks';
import { unlock } from '../lock-unlock';
import { useToolsPanelDropdownMenuProps } from '../utils/hooks';
import HtmlRenderer from '../utils/html-renderer';
import { addUnavailableItem } from '../utils/add-unavailable-item';
import type { TagCloudAttributes } from './types';

const { HTMLElementControl } = unlock( blockEditorPrivateApis );

/**
 * Minimum number of tags a user can show using this block.
 */
const MIN_TAGS = 1;

/**
 * Maximum number of tags a user can show using this block.
 */
const MAX_TAGS = 100;

const MIN_FONT_SIZE = 0.1;
const MAX_FONT_SIZE = 100;

function TagCloudEdit( {
	attributes,
	setAttributes,
	name,
}: BlockEditProps< TagCloudAttributes > ) {
	const {
		taxonomy,
		showTagCounts,
		numberOfTags,
		smallestFontSize,
		largestFontSize,
		tagName,
	} = attributes;

	const [ availableUnits ] = useSettings( 'spacing.units' ) as [
		string[] | undefined,
	];
	const dropdownMenuProps = useToolsPanelDropdownMenuProps();

	// The `pt` unit is used as the default value and is therefore
	// always considered an available unit.
	const units = useCustomUnits( {
		availableUnits: availableUnits
			? [ ...availableUnits, 'pt' ]
			: [ '%', 'px', 'em', 'rem', 'pt' ],
	} );

	const taxonomies = useSelect( ( select ) => {
		const { getTaxonomies, hasFinishedResolution } = select( coreStore );
		const query = { per_page: -1 };
		const records = getTaxonomies( query );
		// A failed request, such as a 403, finishes without records.
		return hasFinishedResolution( 'getTaxonomies', [ query ] )
			? ( records ?? [] )
			: undefined;
	}, [] );

	const taxonomyItems: Array< {
		label: string;
		value: string;
		disabled?: boolean;
	} > = [
		{
			label: __( '- Select -' ),
			value: '',
			disabled: true,
		},
		...addUnavailableItem(
			taxonomies
				?.filter( ( tax ) => !! tax.show_cloud )
				.map( ( item ) => {
					return {
						value: item.slug,
						label: item.name,
					};
				} ),
			taxonomy
		),
	];

	const onFontSizeChange = (
		fontSizeLabel: 'smallestFontSize' | 'largestFontSize',
		newValue?: string
	) => {
		// eslint-disable-next-line @wordpress/no-unused-vars-before-return
		const [ quantity, newUnit ] =
			parseQuantityAndUnitFromRawValue( newValue );
		if ( ! Number.isFinite( quantity ) ) {
			return;
		}
		const updateObj: Partial< TagCloudAttributes > = {
			[ fontSizeLabel ]: newValue,
		};
		// We need to keep in sync the `unit` changes to both `smallestFontSize`
		// and `largestFontSize` attributes.
		Object.entries( {
			smallestFontSize,
			largestFontSize,
		} ).forEach( ( [ attribute, currentValue ] ) => {
			const [ currentQuantity, currentUnit ] =
				parseQuantityAndUnitFromRawValue( currentValue );
			// Only add an update if the other font size attribute has a different unit.
			if ( attribute !== fontSizeLabel && currentUnit !== newUnit ) {
				updateObj[ attribute ] = `${ currentQuantity }${ newUnit }`;
			}
		} );
		setAttributes( updateObj );
	};

	const htmlElementControl = (
		<InspectorControls group="advanced">
			<HTMLElementControl
				tagName={ tagName === 'nav' ? 'nav' : 'p' }
				onChange={ ( value: string ) =>
					setAttributes( {
						tagName: value === 'nav' ? value : undefined,
					} )
				}
				options={ [
					{ label: __( 'Default (<p>)' ), value: 'p' },
					{ label: '<nav>', value: 'nav' },
				] }
			/>
		</InspectorControls>
	);

	const inspectorControls = (
		<InspectorControls>
			<ToolsPanel
				label={ __( 'Settings' ) }
				resetAll={ () => {
					setAttributes( {
						taxonomy: 'post_tag',
						showTagCounts: false,
						numberOfTags: 45,
						smallestFontSize: '8pt',
						largestFontSize: '22pt',
					} );
				} }
				dropdownMenuProps={ dropdownMenuProps }
			>
				<ToolsPanelItem
					hasValue={ () => taxonomy !== 'post_tag' }
					label={ __( 'Taxonomy' ) }
					onDeselect={ () =>
						setAttributes( { taxonomy: 'post_tag' } )
					}
					isShownByDefault
				>
					<SelectControl
						label={ __( 'Taxonomy' ) }
						items={ taxonomyItems }
						itemToStringValue={ ( item ) =>
							`taxonomy:${ item.value }`
						}
						placeholder=""
						value={
							taxonomyItems.find(
								( item ) => item.value === taxonomy
							) ?? null
						}
						onValueChange={ ( item ) =>
							item && setAttributes( { taxonomy: item.value! } )
						}
					/>
				</ToolsPanelItem>
				<ToolsPanelItem
					hasValue={ () =>
						smallestFontSize !== '8pt' || largestFontSize !== '22pt'
					}
					label={ __( 'Font size' ) }
					onDeselect={ () =>
						setAttributes( {
							smallestFontSize: '8pt',
							largestFontSize: '22pt',
						} )
					}
					isShownByDefault
				>
					<Flex gap={ 4 }>
						<FlexItem isBlock>
							<UnitControl
								label={ __( 'Smallest size' ) }
								value={ smallestFontSize }
								onChange={ ( value ) => {
									onFontSizeChange(
										'smallestFontSize',
										value
									);
								} }
								units={ units }
								min={ MIN_FONT_SIZE }
								max={ MAX_FONT_SIZE }
							/>
						</FlexItem>
						<FlexItem isBlock>
							<UnitControl
								label={ __( 'Largest size' ) }
								value={ largestFontSize }
								onChange={ ( value ) => {
									onFontSizeChange(
										'largestFontSize',
										value
									);
								} }
								units={ units }
								min={ MIN_FONT_SIZE }
								max={ MAX_FONT_SIZE }
							/>
						</FlexItem>
					</Flex>
				</ToolsPanelItem>
				<ToolsPanelItem
					hasValue={ () => numberOfTags !== 45 }
					label={ __( 'Number of tags' ) }
					onDeselect={ () => setAttributes( { numberOfTags: 45 } ) }
					isShownByDefault
				>
					<RangeControl
						label={ __( 'Number of tags' ) }
						value={ numberOfTags }
						onChange={ ( value ) =>
							setAttributes( { numberOfTags: value } )
						}
						min={ MIN_TAGS }
						max={ MAX_TAGS }
						required
					/>
				</ToolsPanelItem>
				<ToolsPanelItem
					hasValue={ () => showTagCounts !== false }
					label={ __( 'Show tag counts' ) }
					onDeselect={ () =>
						setAttributes( { showTagCounts: false } )
					}
					isShownByDefault
				>
					<ToggleControl
						label={ __( 'Show tag counts' ) }
						checked={ showTagCounts }
						onChange={ () =>
							setAttributes( { showTagCounts: ! showTagCounts } )
						}
					/>
				</ToolsPanelItem>
			</ToolsPanel>
		</InspectorControls>
	);

	const { content, status, error } = useServerSideRender( {
		// The preview leaves out the `<nav>` wrapper. Block props go on the
		// outermost element, which would move the block's styles off its own.
		attributes: { ...attributes, tagName: undefined },
		skipBlockSupportAttributes: true,
		block: name,
	} );

	const disabledRef = useDisabled();
	const blockProps = useBlockProps( { ref: disabledRef } );

	return (
		<>
			{ inspectorControls }
			{ htmlElementControl }
			{ status === 'loading' && (
				<div { ...blockProps }>
					<WCSpinner />
				</div>
			) }
			{ status === 'error' && (
				<div { ...blockProps }>
					<p>
						{ sprintf(
							/* translators: %s: Error message. */
							__( 'Error: %s' ),
							error!
						) }
					</p>
				</div>
			) }
			{ status === 'success' && (
				<HtmlRenderer wrapperProps={ blockProps } html={ content } />
			) }
		</>
	);
}

export default TagCloudEdit;
