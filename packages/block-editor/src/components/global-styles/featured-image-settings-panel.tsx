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
	// A theme hides the panel with `featuredImageFallback.allowEditing: false`.
	// It still shows when the user already set a value, so that value can be
	// seen and reset rather than applying out of sight.
	return (
		inheritedValue?.featuredImageFallback?.allowEditing !== false ||
		typeof value?.featuredImageFallback?.useFirstImageFromPost === 'boolean'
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

	// The user value decides whether "Reset" is offered; the inherited value
	// (core, theme, and user merged) decides what the toggle shows, so a
	// fallback the theme turns on reads as on until the user changes it.
	const hasUserValue =
		typeof value?.featuredImageFallback?.useFirstImageFromPost ===
		'boolean';
	const useFirstImageFromPost =
		!! inheritedValue?.featuredImageFallback?.useFirstImageFromPost;

	return (
		<ToolsPanel
			label={ _x( 'Display', 'Featured image settings' ) }
			resetAll={ resetFallback }
			panelId={ panelId }
			dropdownMenuProps={ dropdownMenuProps }
		>
			<ToolsPanelItem
				hasValue={ () => hasUserValue }
				label={ __( 'Fallback options' ) }
				onDeselect={ resetFallback }
				// Show the control without opening the menu when the theme
				// already turns a fallback on, so that setting is visible.
				isShownByDefault={ useFirstImageFromPost }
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
						checked={ useFirstImageFromPost }
						onCheckedChange={ ( checked ) =>
							onChange( { useFirstImageFromPost: checked } )
						}
					/>
				</Stack>
			</ToolsPanelItem>
		</ToolsPanel>
	);
}
