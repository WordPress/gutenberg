import { getBlockType, store as blocksStore } from '@wordpress/blocks';
import {
	__experimentalToolsPanel as ToolsPanel,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { DataForm } from '@wordpress/dataviews';
import { useContext, useMemo } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import InspectorControls from '../components/inspector-controls';
import { useBlockEditingMode } from '../components/block-editing-mode';
import { store as blockEditorStore } from '../store';
import { unlock } from '../lock-unlock';
import BlockContext from '../components/block-context';
import { useToolsPanelDropdownMenuProps } from '../components/global-styles/utils';
import { generateFieldsFromAttributes } from './generate-fields-from-attributes';
import type { AutoGenerateAttribute, AutoRegisterControlsProps } from './types';

/**
 * Checks if a block has any attributes marked for auto-generated inspector controls.
 *
 * @param blockTypeAttributes - The block type's attributes object.
 * @return True if any attribute has autoGenerateControl marker.
 */
function hasAutoGenerateControl(
	blockTypeAttributes: Record< string, AutoGenerateAttribute > | undefined
): boolean {
	if ( ! blockTypeAttributes ) {
		return false;
	}
	return Object.values( blockTypeAttributes ).some(
		( attr ) => attr?.autoGenerateControl
	);
}

/**
 * Renders DataForm-based inspector controls for auto-registered PHP-only blocks.
 *
 * Fields are generated on-the-fly from attributes marked with `autoGenerateControl`
 * during PHP registration.
 *
 * @param props               Component props.
 * @param props.name          Block name.
 * @param props.clientId      Block client ID.
 * @param props.setAttributes Function to update block attributes.
 */
function AutoRegisterControls( {
	name,
	clientId,
	setAttributes,
}: AutoRegisterControlsProps ) {
	const blockEditingMode = useBlockEditingMode();
	const dropdownMenuProps = useToolsPanelDropdownMenuProps();

	const blockContext = useContext( BlockContext );

	const attributes = useSelect(
		( select ) => {
			const _attributes =
				select( blockEditorStore ).getBlockAttributes( clientId );
			if ( ! _attributes?.metadata?.bindings ) {
				return _attributes;
			}

			const { getBlockBindingsSource } = unlock( select( blocksStore ) );
			return Object.entries( _attributes.metadata.bindings ).reduce(
				( acc, [ attribute, binding ] ) => {
					const source = getBlockBindingsSource( binding.source );
					if ( ! source ) {
						return acc;
					}
					const values = source.getValues( {
						select,
						context: blockContext,
						bindings: { [ attribute ]: binding },
					} );
					return { ...acc, ...values };
				},
				_attributes
			);
		},
		[ blockContext, clientId ]
	);

	// Attributes bound to a registered source. A binding to an unregistered
	// source is skipped like in the values above.
	const boundAttributes = useSelect(
		( select ) => {
			const bindings =
				select( blockEditorStore ).getBlockAttributes( clientId )
					?.metadata?.bindings;
			if ( ! bindings ) {
				return [];
			}
			const { getBlockBindingsSource } = unlock( select( blocksStore ) );
			return Object.entries( bindings )
				.filter( ( [ , binding ] ) =>
					getBlockBindingsSource( binding.source )
				)
				.map( ( [ attributeName ] ) => attributeName );
		},
		[ clientId ]
	);

	const blockType = getBlockType( name );

	// Generate fields from user-defined attributes marked by PHP.
	// The autoGenerateControl marker excludes block support attributes
	// (which have their own UI) and internal state (role: 'local').
	// Memoized since blockType.attributes don't change after registration.
	const fields = useMemo( () => {
		if ( ! blockType?.attributes ) {
			return [];
		}
		return generateFieldsFromAttributes( blockType.attributes ).fields;
	}, [ blockType?.attributes ] );

	if ( blockEditingMode !== 'default' ) {
		return null;
	}

	if ( ! fields || fields.length === 0 ) {
		return null;
	}

	// The editor can't tell whether a bound value is at its default, so
	// bound attributes are left out of reset.
	const isBound = ( attributeName: string ) =>
		boundAttributes.includes( attributeName );

	return (
		<InspectorControls>
			<ToolsPanel
				label={ __( 'Settings' ) }
				resetAll={ () => {
					setAttributes(
						Object.fromEntries(
							fields
								.filter( ( field ) => ! isBound( field.id ) )
								.map( ( field ) => [
									field.id,
									blockType?.attributes?.[ field.id ]
										?.default,
								] )
						)
					);
				} }
				dropdownMenuProps={ dropdownMenuProps }
			>
				{ fields.map( ( field ) => (
					<ToolsPanelItem
						key={ field.id }
						label={ field.label ?? field.id }
						hasValue={ () =>
							! isBound( field.id ) &&
							attributes?.[ field.id ] !==
								blockType?.attributes?.[ field.id ]?.default
						}
						isShownByDefault
						onDeselect={ () =>
							setAttributes( {
								[ field.id ]:
									blockType?.attributes?.[ field.id ]
										?.default,
							} )
						}
					>
						<DataForm
							// The controls only render for a block in the store.
							data={ attributes! }
							fields={ fields }
							form={ { fields: [ field.id ] } }
							onChange={ setAttributes }
						/>
					</ToolsPanelItem>
				) ) }
			</ToolsPanel>
		</InspectorControls>
	);
}

export default {
	edit: AutoRegisterControls,
	attributeKeys: [],
	hasSupport( name: string ) {
		const blockType = getBlockType( name );
		return hasAutoGenerateControl( blockType?.attributes );
	},
};
