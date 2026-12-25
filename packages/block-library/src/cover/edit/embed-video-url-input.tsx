import { useState } from '@wordpress/element';
import {
	__experimentalConfirmDialog as ConfirmDialog,
	TextControl,
	Notice as WCNotice,
	Modal,
	Button,
	__experimentalInputControl as InputControl,
	__experimentalInputControlSuffixWrapper as InputControlSuffixWrapper,
} from '@wordpress/components';
import { URLPopover } from '@wordpress/block-editor';
import { keyboardReturn } from '@wordpress/icons';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { isValidVideoEmbedUrl } from '../embed-video-utils';
import type { EmbedVideoUrlInputProps } from '../types';

export default function EmbedVideoUrlInput( {
	onSubmit,
	onClose,
	initialUrl = '',
	allowedVideoProviders,
	anchor,
}: EmbedVideoUrlInputProps ) {
	const variant = window.localStorage.getItem( 'coverEmbedVariant' );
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

	const onChangeUrl = ( value?: string ) => {
		setUrl( value ?? '' );
		setError( '' );
	};

	const inlineError = error ? (
		<p
			id="cover-embed-url-error"
			role="alert"
			style={ {
				color: '#cc1818',
				margin: '8px 0 0',
				fontSize: '12px',
			} }
		>
			{ error }
		</p>
	) : null;

	if ( variant === 'modal' ) {
		return (
			<Modal
				title={ __( 'Embed video from URL' ) }
				onRequestClose={ onClose }
				focusOnMount="firstContentElement"
				size="medium"
			>
				<form
					onSubmit={ ( event ) => {
						event.preventDefault();
						handleConfirm();
					} }
				>
					<Stack direction="column" gap="xl">
						<div>
							<TextControl
								__next40pxDefaultSize
								type="url"
								label={ __( 'Video URL' ) }
								value={ url }
								onChange={ onChangeUrl }
								placeholder={ __(
									'Enter YouTube, Vimeo, or other video URL'
								) }
								help={ __(
									'Add a background video to the cover block that will autoplay in a loop.'
								) }
								aria-invalid={ !! error }
								aria-describedby={
									error ? 'cover-embed-url-error' : undefined
								}
							/>
							{ inlineError }
						</div>
						<Stack direction="row" gap="sm" justify="flex-end">
							<Button
								__next40pxDefaultSize
								variant="tertiary"
								onClick={ onClose }
							>
								{ __( 'Cancel' ) }
							</Button>
							<Button
								__next40pxDefaultSize
								variant="primary"
								type="submit"
							>
								{ __( 'Add video' ) }
							</Button>
						</Stack>
					</Stack>
				</form>
			</Modal>
		);
	}

	if ( variant === 'popover' ) {
		return (
			<URLPopover anchor={ anchor } onClose={ onClose }>
				<form
					className="block-editor-media-placeholder__url-input-form"
					onSubmit={ ( event ) => {
						event.preventDefault();
						handleConfirm();
					} }
					style={ { width: 320 } }
				>
					<InputControl
						__next40pxDefaultSize
						label={ __( 'Video URL' ) }
						hideLabelFromVision
						type="url"
						placeholder={ __( 'Paste YouTube, Vimeo, or other video URL' ) }
						onChange={ onChangeUrl }
						value={ url }
						aria-invalid={ !! error }
						aria-describedby={
							error ? 'cover-embed-url-error' : undefined
						}
						suffix={
							<InputControlSuffixWrapper variant="control">
								<Button
									size="small"
									icon={ keyboardReturn }
									label={ __( 'Add video' ) }
									type="submit"
								/>
							</InputControlSuffixWrapper>
						}
					/>
					{ inlineError }
				</form>
			</URLPopover>
		);
	}

	return (
		<ConfirmDialog
			isOpen
			onConfirm={ handleConfirm }
			onCancel={ onClose }
			confirmButtonText={ __( 'Add video' ) }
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
