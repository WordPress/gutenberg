import { useState } from '@wordpress/element';
import {
	__experimentalConfirmDialog as ConfirmDialog,
	TextControl,
	Notice as WCNotice,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { isValidVideoEmbedUrl } from '../embed-video-utils';
import type { EmbedVideoUrlInputProps } from '../types';

export default function EmbedVideoUrlInput( {
	onSubmit,
	onClose,
	initialUrl = '',
	allowedVideoProviders,
}: EmbedVideoUrlInputProps ) {
	const [ url, setUrl ] = useState( initialUrl );
	const [ error, setError ] = useState( '' );

	const handleConfirm = () => {
		if ( ! url ) {
			setError( __( 'Please enter a URL.' ) );
			return;
		}

		if ( ! isValidVideoEmbedUrl( url, allowedVideoProviders ) ) {
			setError(
				__(
					'This URL is not supported. Please enter a valid video link from a supported provider.'
				)
			);
			return;
		}

		onSubmit( url );
		onClose();
	};

	return (
		<ConfirmDialog
			isOpen
			onConfirm={ handleConfirm }
			onCancel={ onClose }
			confirmButtonText={ __( 'Add video' ) }
			focusOnMount="firstContentElement"
			size="medium"
		>
			<Stack direction="column" gap="lg">
				{ error && (
					<WCNotice status="error" isDismissible={ false }>
						{ error }
					</WCNotice>
				) }
				<TextControl
					type="url"
					label={ __( 'Video URL' ) }
					value={ url }
					onChange={ ( value ) => {
						setUrl( value );
						setError( '' );
					} }
					placeholder={ __(
						'Enter YouTube, Vimeo, or other video URL'
					) }
					help={ __(
						'Add a background video to the cover block that will autoplay in a loop.'
					) }
				/>
			</Stack>
		</ConfirmDialog>
	);
}
