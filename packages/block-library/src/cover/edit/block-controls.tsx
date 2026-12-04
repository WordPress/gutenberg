import { useState } from '@wordpress/element';
import {
	BlockControls,
	MediaReplaceFlow,
	useSettings,
	__experimentalBlockAlignmentMatrixControl as BlockAlignmentMatrixControl,
	__experimentalBlockFullHeightAligmentControl as FullHeightAlignmentControl,
} from '@wordpress/block-editor';
import { __ } from '@wordpress/i18n';
import { MenuItem, ToolbarButton } from '@wordpress/components';
import { crop, link } from '@wordpress/icons';
import { ALLOWED_MEDIA_TYPES, EMBED_VIDEO_BACKGROUND_TYPE } from '../shared';
import EmbedVideoUrlInput from './embed-video-url-input';
import { getAllowedVideoProviders } from '../embed-video-utils';
import { getActiveMinHeightStyle } from './min-height-style-state';
import { getStyleStateKey, setStateDimensions } from '../../utils/style-state';
import type { CoverBlockControlsProps } from '../types';

const FULL_HEIGHT = '100vh';

export default function CoverBlockControls( {
	attributes,
	setAttributes,
	onSelectMedia,
	currentSettings,
	toggleUseFeaturedImage,
	onClearMedia,
	onSelectEmbedUrl,
	onEditMedia,
	editMediaButtonRef,
	showEditMediaButton,
	isEditMediaDisabled,
	blockEditingMode,
	selectedStyleState,
}: CoverBlockControlsProps ) {
	const {
		contentPosition,
		id,
		useFeaturedImage,
		style,
		backgroundType,
		allowedVideoProviders,
	} = attributes;
	const { hasInnerBlocks, url } = currentSettings;

	const filteredVideoProviders = getAllowedVideoProviders(
		allowedVideoProviders
	);
	const hasAllowedVideoProviders = filteredVideoProviders.length > 0;

	const [ isMinHeightEnabled ] = useSettings( 'dimensions.minHeight' ) as [
		boolean,
	];
	// The toggle reads and writes the minimum height of the style state the
	// canvas previews, as the inspector does.
	const { minHeight, isMinHeightInherited, hasAspectRatio } =
		getActiveMinHeightStyle( style, selectedStyleState );
	const stateKey = getStyleStateKey( selectedStyleState );
	// The value to restore is kept per state, so toggling in one state
	// doesn't restore a value from another.
	const [ prevMinHeights, setPrevMinHeights ] = useState<
		Record< string, string | undefined >
	>( {} );
	const [ isEmbedUrlInputOpen, setIsEmbedUrlInputOpen ] = useState( false );
	// A full height inherited from the default style isn't shown as active:
	// toggling it off can only remove a value the state sets itself.
	const isMinFullHeight =
		minHeight === FULL_HEIGHT && ! isMinHeightInherited && ! hasAspectRatio;
	const isContentOnlyMode = blockEditingMode === 'contentOnly';

	// Reset aspect ratio when minHeight is set.
	const setMinHeight = ( nextMinHeight?: string ) =>
		setAttributes( {
			style: setStateDimensions( style, selectedStyleState, {
				minHeight: nextMinHeight,
				aspectRatio: undefined,
			} ),
		} );

	const toggleMinFullHeight = () => {
		if ( isMinFullHeight ) {
			const prevMinHeight = prevMinHeights[ stateKey ];
			return setMinHeight(
				prevMinHeight === FULL_HEIGHT ? undefined : prevMinHeight
			);
		}
		setPrevMinHeights( ( current ) => ( {
			...current,
			[ stateKey ]: isMinHeightInherited ? undefined : minHeight,
		} ) );
		return setMinHeight( FULL_HEIGHT );
	};

	return (
		<>
			{ ! isContentOnlyMode && (
				<BlockControls group="block">
					<BlockAlignmentMatrixControl
						label={ __( 'Change content position' ) }
						value={ contentPosition }
						onChange={ ( nextPosition ) =>
							setAttributes( {
								contentPosition: nextPosition,
							} )
						}
						isDisabled={ ! hasInnerBlocks }
					/>
					{ isMinHeightEnabled && (
						<FullHeightAlignmentControl
							isActive={ isMinFullHeight }
							onToggle={ toggleMinFullHeight }
							isDisabled={ ! hasInnerBlocks }
						/>
					) }
					{ showEditMediaButton && (
						<ToolbarButton
							ref={ editMediaButtonRef }
							icon={ crop }
							label={ __( 'Edit image' ) }
							onClick={ onEditMedia }
							aria-haspopup="dialog"
							// Disable rather than hide while the edited image
							// loads, so the button keeps focus when the modal
							// closes instead of dropping it to the canvas.
							disabled={ isEditMediaDisabled }
						/>
					) }
				</BlockControls>
			) }
			<BlockControls group="other">
				<MediaReplaceFlow
					mediaId={ id }
					mediaURL={ url }
					allowedTypes={ ALLOWED_MEDIA_TYPES }
					onSelect={ onSelectMedia }
					onToggleFeaturedImage={ toggleUseFeaturedImage }
					useFeaturedImage={ useFeaturedImage }
					name={ ! url ? __( 'Add media' ) : __( 'Replace' ) }
					onReset={ onClearMedia }
					variant="toolbar"
				>
					{ ( { onClose } ) =>
						hasAllowedVideoProviders ? (
							<MenuItem
								icon={ link }
								onClick={ () => {
									setIsEmbedUrlInputOpen( true );
									onClose();
								} }
							>
								{ __( 'Embed video from URL' ) }
							</MenuItem>
						) : null
					}
				</MediaReplaceFlow>
			</BlockControls>
			{ isEmbedUrlInputOpen && (
				<EmbedVideoUrlInput
					onSubmit={ ( embedUrl ) => {
						onSelectEmbedUrl( embedUrl );
					} }
					onClose={ () => setIsEmbedUrlInputOpen( false ) }
					initialUrl={
						backgroundType === EMBED_VIDEO_BACKGROUND_TYPE
							? url
							: ''
					}
					allowedVideoProviders={ filteredVideoProviders }
				/>
			) }
		</>
	);
}
