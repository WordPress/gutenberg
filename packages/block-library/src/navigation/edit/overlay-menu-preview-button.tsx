import {
	Button as WCButton,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Icon, close } from '@wordpress/icons';
import OverlayMenuIcon from './overlay-menu-icon';
import OverlayMenuPreviewControls from './overlay-menu-preview-controls';
import type { OverlayMenuPreviewButtonProps } from '../types';

/**
 * Overlay Menu Preview Button component.
 *
 * @param props                           Component props.
 * @param props.isResponsive              Whether overlay menu is responsive.
 * @param props.overlayMenuPreview        Whether overlay menu preview is open.
 * @param props.setOverlayMenuPreview     Function to toggle overlay menu preview.
 * @param props.hasIcon                   Whether the overlay menu has an icon.
 * @param props.icon                      Icon type for overlay menu.
 * @param props.setAttributes             Function to update block attributes.
 * @param props.overlayMenuPreviewClasses CSS classes for overlay menu preview button.
 * @param props.overlayMenuPreviewId      ID for overlay menu preview.
 * @param props.containerStyle            Optional style for the preview container.
 * @return The overlay menu preview button or null if not responsive.
 */
export default function OverlayMenuPreviewButton( {
	isResponsive,
	overlayMenuPreview,
	setOverlayMenuPreview,
	hasIcon,
	icon,
	setAttributes,
	overlayMenuPreviewClasses,
	overlayMenuPreviewId,
	containerStyle,
}: OverlayMenuPreviewButtonProps ) {
	if ( ! isResponsive ) {
		return null;
	}

	return (
		<>
			<WCButton
				__next40pxDefaultSize
				className={ overlayMenuPreviewClasses }
				onClick={ () => setOverlayMenuPreview( ! overlayMenuPreview ) }
				aria-label={ __( 'Overlay menu controls' ) }
				aria-controls={ overlayMenuPreviewId }
				aria-expanded={ overlayMenuPreview }
			>
				{ hasIcon && (
					<>
						<OverlayMenuIcon icon={ icon } />
						<Icon icon={ close } />
					</>
				) }
				{ ! hasIcon && (
					<>
						<span>{ __( 'Menu' ) }</span>
						<span>{ __( 'Close' ) }</span>
					</>
				) }
			</WCButton>
			{ overlayMenuPreview && (
				<VStack
					id={ overlayMenuPreviewId }
					spacing={ 4 }
					style={ containerStyle }
				>
					<OverlayMenuPreviewControls
						hasIcon={ hasIcon }
						icon={ icon }
						setAttributes={ setAttributes }
					/>
				</VStack>
			) }
		</>
	);
}
