import {
	__experimentalVStack as VStack,
	__experimentalToggleGroupControl as ToggleGroupControl,
	__experimentalToggleGroupControlOption as ToggleGroupControlOption,
	ToggleControl,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import OverlayMenuIcon from './overlay-menu-icon';
import type { OverlayMenuPreviewControlsProps } from '../types';

/**
 * Overlay Menu Preview Controls component.
 * Used within PanelBody context (not ToolsPanel).
 *
 * @param props               Component props.
 * @param props.hasIcon       Whether the overlay menu has an icon.
 * @param props.icon          Icon type for overlay menu.
 * @param props.setAttributes Function to update block attributes.
 * @return The overlay menu preview controls.
 */
export default function OverlayMenuPreviewControls( {
	hasIcon,
	icon,
	setAttributes,
}: OverlayMenuPreviewControlsProps ) {
	return (
		<VStack spacing={ 4 }>
			<ToggleControl
				label={ __( 'Show icon button' ) }
				help={ __(
					'Configure the visual appearance of the button that toggles the overlay menu.'
				) }
				onChange={ ( value ) => setAttributes( { hasIcon: value } ) }
				checked={ hasIcon }
			/>
			<ToggleGroupControl
				className="wp-block-navigation__overlay-menu-icon-toggle-group"
				label={ __( 'Icon' ) }
				value={ icon }
				onChange={ ( value ) =>
					setAttributes( { icon: value as string } )
				}
				isBlock
			>
				<ToggleGroupControlOption
					value="handle"
					aria-label={ __( 'handle' ) }
					label={
						(
							<OverlayMenuIcon icon="handle" />
						 ) as unknown as string
					}
				/>
				<ToggleGroupControlOption
					value="menu"
					aria-label={ __( 'menu' ) }
					label={
						( <OverlayMenuIcon icon="menu" /> ) as unknown as string
					}
				/>
			</ToggleGroupControl>
		</VStack>
	);
}
