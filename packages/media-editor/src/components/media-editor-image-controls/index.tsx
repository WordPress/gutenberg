import { Button as WCButton } from '@wordpress/components';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components -- Intentional early adoption of the new Menu, pending WordPress/gutenberg#76135.
	Menu,
	Tooltip,
} from '@wordpress/ui';
import { __ } from '@wordpress/i18n';
import {
	aspectRatio as aspectRatioIcon,
	crop,
	getAspectRatioIcon,
	rotateLeft,
	rotateRight,
	flipHorizontal,
	flipVertical,
	lineSolid,
	plus,
} from '@wordpress/icons';
import { useMediaEditor } from '../../state';
import type { AspectRatioPreset } from '../../state/aspect-ratio-presets';
import { useCropOptions } from '../media-editor/use-crop-options';
import { useCropToContent } from '../media-editor/use-crop-to-content';

/**
 * Default zoom factor per +/- click. Zooming is geometric, so a fixed
 * multiplier — rather than an additive step — makes each click feel like the
 * same amount of zoom at any level (an additive `+0.1` is a 10% jump at 1× but
 * a ~1% nudge at 10×). `1.2` is ~+20% per click. Overridable via the
 * `zoomFactor` prop.
 */
export const DEFAULT_ZOOM_FACTOR = 1.2;

export interface MediaEditorImageControlsProps {
	/**
	 * When `true`, render rotate, flip and zoom as labelled groups — the Crop
	 * panel layout used on wide viewports. When `false` (default), render a
	 * single flat row of icon buttons — the footer layout used at narrower
	 * widths.
	 */
	withLabels?: boolean;
	/**
	 * When `true`, include an aspect-ratio dropdown in the flat toolbar.
	 * Omitted from the labelled panel layout because the Crop panel already
	 * renders the full aspect-ratio select control.
	 */
	showAspectRatioControl?: boolean;
	/** Optional caller-supplied aspect-ratio presets. */
	aspectRatioPresets?: AspectRatioPreset[];
	/**
	 * Multiplier applied to the zoom per +/- click — zoom in multiplies by it,
	 * zoom out divides by it. Must be greater than 1. Defaults to
	 * `DEFAULT_ZOOM_FACTOR` (1.2).
	 */
	zoomFactor?: number;
	/**
	 * Disable every control. Set while the edit is saving, so the crop the
	 * request was built from cannot change under it.
	 */
	disabled?: boolean;
}

/**
 * Image editing controls placed independently per viewport: on wide viewports
 * rotate/flip/zoom render inside the Crop panel (`withLabels`), and at narrower
 * widths they fall back into the footer toolbar (flat row), where the
 * aspect-ratio dropdown can also be shown.
 *
 * @param props
 * @param props.withLabels
 * @param props.showAspectRatioControl
 * @param props.aspectRatioPresets
 * @param props.zoomFactor
 * @param props.disabled
 */
export default function MediaEditorImageControls( {
	withLabels = false,
	showAspectRatioControl = false,
	aspectRatioPresets,
	zoomFactor = DEFAULT_ZOOM_FACTOR,
	disabled = false,
}: MediaEditorImageControlsProps ) {
	const { state, setFlip, snapRotate90, setZoom, minZoom, maxZoom } =
		useMediaEditor().imageEditor;
	const { aspectRatioValue, setAspectRatioValue, aspectRatioOptions } =
		useCropOptions( { aspectRatioPresets } );
	const hasAspectRatioControl = ! withLabels && showAspectRatioControl;
	const zoomByFactor = ( factor: number ) => {
		setZoom(
			Math.min( maxZoom, Math.max( minZoom, state.zoom * factor ) )
		);
	};

	const rotateButtons = (
		<>
			<WCButton
				size="compact"
				icon={ rotateLeft }
				label={ __( 'Rotate 90° counter-clockwise' ) }
				showTooltip
				disabled={ disabled }
				accessibleWhenDisabled
				onClick={ () => snapRotate90( -1 ) }
			/>
			<WCButton
				size="compact"
				icon={ rotateRight }
				label={ __( 'Rotate 90° clockwise' ) }
				showTooltip
				disabled={ disabled }
				accessibleWhenDisabled
				onClick={ () => snapRotate90( 1 ) }
			/>
		</>
	);

	const flipButtons = (
		<>
			<WCButton
				size="compact"
				icon={ flipHorizontal }
				label={ __( 'Flip horizontal' ) }
				showTooltip
				isPressed={ state.flip.horizontal }
				disabled={ disabled }
				accessibleWhenDisabled
				onClick={ () =>
					setFlip( {
						horizontal: ! state.flip.horizontal,
						vertical: state.flip.vertical,
					} )
				}
			/>
			<WCButton
				size="compact"
				icon={ flipVertical }
				label={ __( 'Flip vertical' ) }
				showTooltip
				isPressed={ state.flip.vertical }
				disabled={ disabled }
				accessibleWhenDisabled
				onClick={ () =>
					setFlip( {
						horizontal: state.flip.horizontal,
						vertical: ! state.flip.vertical,
					} )
				}
			/>
		</>
	);

	const zoomButtons = (
		<>
			<WCButton
				size="compact"
				icon={ plus }
				label={ __( 'Zoom in' ) }
				showTooltip
				disabled={ disabled || state.zoom >= maxZoom }
				accessibleWhenDisabled
				onClick={ () => zoomByFactor( zoomFactor ) }
			/>
			<WCButton
				size="compact"
				icon={ lineSolid }
				label={ __( 'Zoom out' ) }
				showTooltip
				disabled={ disabled || state.zoom <= minZoom }
				accessibleWhenDisabled
				onClick={ () => zoomByFactor( 1 / zoomFactor ) }
			/>
		</>
	);

	const { canCropToContent, cropToContent } = useCropToContent();
	// Say why the button is off, unless it is off only while saving.
	const hasNothingToTrim = ! disabled && ! canCropToContent;
	const cropToContentButton = (
		<Tooltip.Root>
			<Tooltip.Trigger
				render={
					<WCButton
						size="compact"
						icon={ crop }
						label={ __( 'Crop to content' ) }
						description={
							hasNothingToTrim
								? __( 'Nothing to trim.' )
								: undefined
						}
						showTooltip={ false }
						disabled={ disabled || ! canCropToContent }
						accessibleWhenDisabled
						onClick={ cropToContent }
					/>
				}
			/>
			<Tooltip.Popup>
				{ hasNothingToTrim
					? __( 'Crop to content: nothing to trim' )
					: __( 'Crop to content' ) }
			</Tooltip.Popup>
		</Tooltip.Root>
	);

	const aspectRatioDropdown = hasAspectRatioControl ? (
		<Menu.Root>
			<Menu.Trigger
				disabled={ disabled }
				render={
					<WCButton
						size="compact"
						icon={ aspectRatioIcon }
						label={ __( 'Aspect ratio' ) }
						accessibleWhenDisabled
					/>
				}
			/>
			<Menu.Popup
				positioner={ <Menu.Positioner side="top" align="center" /> }
			>
				<Menu.RadioGroup
					value={ aspectRatioValue }
					onValueChange={ ( value ) => {
						if ( ! disabled ) {
							setAspectRatioValue( value );
						}
					} }
				>
					<Menu.GroupLabel>{ __( 'Aspect ratio' ) }</Menu.GroupLabel>
					{ aspectRatioOptions.map( ( preset ) => (
						<Menu.RadioItem
							key={ preset.value }
							value={ preset.value.toString() }
							closeOnClick
							disabled={ disabled }
							prefix={
								<Menu.PrefixIcon
									icon={ getAspectRatioIcon( preset.value ) }
								/>
							}
						>
							<Menu.ItemLabel>{ preset.label }</Menu.ItemLabel>
						</Menu.RadioItem>
					) ) }
				</Menu.RadioGroup>
			</Menu.Popup>
		</Menu.Root>
	) : null;

	if ( withLabels ) {
		return (
			<div className="media-editor-image-controls is-stacked">
				<div className="media-editor-image-controls__transforms">
					<div
						className="media-editor-image-controls__group"
						role="group"
						aria-label={ __( 'Rotate' ) }
					>
						<span
							className="media-editor-image-controls__label"
							aria-hidden="true"
						>
							{ __( 'Rotate' ) }
						</span>
						<div className="media-editor-image-controls__buttons">
							{ rotateButtons }
						</div>
					</div>
					<div
						className="media-editor-image-controls__group"
						role="group"
						aria-label={ __( 'Flip' ) }
					>
						<span
							className="media-editor-image-controls__label"
							aria-hidden="true"
						>
							{ __( 'Flip' ) }
						</span>
						<div className="media-editor-image-controls__buttons">
							{ flipButtons }
						</div>
					</div>
				</div>
				<div className="media-editor-image-controls__transforms">
					<div
						className="media-editor-image-controls__group"
						role="group"
						aria-label={ __( 'Zoom' ) }
					>
						<span
							className="media-editor-image-controls__label"
							aria-hidden="true"
						>
							{ __( 'Zoom' ) }
						</span>
						<div className="media-editor-image-controls__buttons">
							{ zoomButtons }
						</div>
					</div>
					<div
						className="media-editor-image-controls__group"
						role="group"
						aria-label={ __( 'Trim' ) }
					>
						<span
							className="media-editor-image-controls__label"
							aria-hidden="true"
						>
							{ __( 'Trim' ) }
						</span>
						<div className="media-editor-image-controls__buttons">
							{ cropToContentButton }
						</div>
					</div>
				</div>
			</div>
		);
	}

	return (
		<div className="media-editor-image-controls">
			{ rotateButtons }
			{ flipButtons }
			{ zoomButtons }
			{ cropToContentButton }
			{ aspectRatioDropdown }
		</div>
	);
}
