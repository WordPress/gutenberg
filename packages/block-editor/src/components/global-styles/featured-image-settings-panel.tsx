import {
	__experimentalToolsPanel as ToolsPanel,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
import { Fieldset, Stack, SwitchControl } from '@wordpress/ui';
import { __, _x } from '@wordpress/i18n';
import { useToolsPanelDropdownMenuProps } from './utils';
import type { FeaturedImageSettingsPanelProps } from './types';

export function useHasFeaturedImageSettingsPanel(
	name: string,
	value: FeaturedImageSettingsPanelProps[ 'value' ],
	inheritedValue: FeaturedImageSettingsPanelProps[ 'inheritedValue' ]
) {
	if ( name !== 'core/post-featured-image' ) {
		return false;
	}
	// A value the user already saved stays visible so it can be reset.
	return (
		inheritedValue?.featuredImage?.allowEditing !== false ||
		!! value?.featuredImage?.fallback?.source
	);
}

export default function FeaturedImageSettingsPanel( {
	onChange,
	value,
	inheritedValue,
	panelId,
}: FeaturedImageSettingsPanelProps ) {
	const dropdownMenuProps = useToolsPanelDropdownMenuProps();
	const resetFallback = () => onChange( undefined );
	const useFirstImageInContent =
		inheritedValue?.featuredImage?.fallback?.source ===
		'firstImageInContent';

	return (
		<ToolsPanel
			label={ _x( 'Settings', 'Featured image settings' ) }
			resetAll={ resetFallback }
			panelId={ panelId }
			dropdownMenuProps={ dropdownMenuProps }
		>
			<ToolsPanelItem
				hasValue={ () => !! value?.featuredImage?.fallback?.source }
				label={ __( 'Fallback options' ) }
				onDeselect={ resetFallback }
				isShownByDefault
				panelId={ panelId }
			>
				<Stack render={ <Fieldset.Root /> } direction="column" gap="md">
					<Fieldset.Legend>
						{ __( 'Fallback options' ) }
					</Fieldset.Legend>
					<Fieldset.Description>
						{ __(
							'Define what’s used as the featured image in Query Loops when no featured image is set.'
						) }
					</Fieldset.Description>
					<SwitchControl
						label={ __( 'Use first image in content' ) }
						checked={ useFirstImageInContent }
						onCheckedChange={ ( checked ) =>
							onChange( checked ? 'firstImageInContent' : 'none' )
						}
					/>
				</Stack>
			</ToolsPanelItem>
		</ToolsPanel>
	);
}
