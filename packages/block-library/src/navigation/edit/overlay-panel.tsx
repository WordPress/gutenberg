import {
	PanelBody,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { useState } from '@wordpress/element';
import OverlayTemplatePartSelector from './overlay-template-part-selector';
import OverlayVisibilityControl from './overlay-visibility-control';
import OverlayMenuPreviewButton from './overlay-menu-preview-button';
import OverlayPreview from './overlay-preview';
import type { OverlayPanelProps } from '../types';

/**
 * Overlay Panel component for Navigation block.
 *
 * @param props                           Component props.
 * @param props.overlayMenu               Overlay menu setting ('never', 'mobile', 'always').
 * @param props.overlay                   Currently selected overlay template part ID.
 * @param props.setAttributes             Function to update block attributes.
 * @param props.onNavigateToEntityRecord  Function to navigate to template part editor.
 * @param props.overlayMenuPreview        Whether overlay menu preview is open.
 * @param props.setOverlayMenuPreview     Function to toggle overlay menu preview.
 * @param props.hasIcon                   Whether the overlay menu has an icon.
 * @param props.icon                      Icon type for overlay menu.
 * @param props.overlayMenuPreviewClasses CSS classes for overlay menu preview button.
 * @param props.overlayMenuPreviewId      ID for overlay menu preview.
 * @param props.isResponsive              Whether overlay menu is responsive.
 * @param props.currentTheme              Current theme stylesheet name.
 * @param props.hasOverlays               Whether any overlay template parts exist.
 * @param props.navigationAttributes      Parent Navigation block attributes.
 * @return The overlay panel component or null if overlay is disabled.
 */
export default function OverlayPanel( {
	overlayMenu,
	overlay,
	setAttributes,
	onNavigateToEntityRecord,
	overlayMenuPreview,
	setOverlayMenuPreview,
	hasIcon,
	icon,
	overlayMenuPreviewClasses,
	overlayMenuPreviewId,
	isResponsive,
	currentTheme,
	hasOverlays,
	navigationAttributes,
}: OverlayPanelProps ) {
	const [ isCreatingOverlay, setIsCreatingOverlay ] = useState( false );

	return (
		<PanelBody title={ __( 'Overlay' ) } initialOpen>
			<VStack spacing={ 4 }>
				<OverlayVisibilityControl
					overlayMenu={ overlayMenu }
					setAttributes={ setAttributes }
				/>

				{ overlayMenu !== 'never' && (
					<OverlayMenuPreviewButton
						isResponsive={ isResponsive }
						overlayMenuPreview={ overlayMenuPreview }
						setOverlayMenuPreview={ setOverlayMenuPreview }
						hasIcon={ hasIcon }
						icon={ icon }
						setAttributes={ setAttributes }
						overlayMenuPreviewClasses={ overlayMenuPreviewClasses }
						overlayMenuPreviewId={ overlayMenuPreviewId }
					/>
				) }

				{ overlayMenu !== 'never' && (
					<OverlayTemplatePartSelector
						overlay={ overlay }
						overlayMenu={ overlayMenu }
						setAttributes={ setAttributes }
						onNavigateToEntityRecord={ onNavigateToEntityRecord }
						isCreatingOverlay={ isCreatingOverlay }
						setIsCreatingOverlay={ setIsCreatingOverlay }
						navigationAttributes={ navigationAttributes }
					/>
				) }

				{ overlayMenu !== 'never' &&
					overlay &&
					hasOverlays &&
					! isCreatingOverlay && (
						<OverlayPreview
							overlay={ overlay }
							currentTheme={ currentTheme }
						/>
					) }
			</VStack>
		</PanelBody>
	);
}
