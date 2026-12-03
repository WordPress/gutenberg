import { __, sprintf } from '@wordpress/i18n';
import { useSelect } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { Icon, Stack } from '@wordpress/ui';
import { store as editorStore } from '../../store';
import { unlock } from '../../lock-unlock';
import { DEVICE_TYPE_METADATA } from '../../utils/device-type';
import { useLiveCanvasSize } from '../resizable-editor/live-canvas-size';

/** Reports the width-constrained viewport and responsive editing state in the footer. */
export default function ViewportStatus() {
	const {
		deviceType,
		canvasWidth: storedCanvasWidth,
		canvasHeight: storedCanvasHeight,
		physicalCanvasWidth,
		isResponsiveEditing,
	} = useSelect( ( select ) => {
		const {
			getDeviceType,
			getCanvasWidth,
			getCanvasHeight,
			getPhysicalCanvasWidth,
		} = unlock( select( editorStore ) );
		return {
			deviceType: getDeviceType(),
			canvasWidth: getCanvasWidth(),
			canvasHeight: getCanvasHeight(),
			physicalCanvasWidth: getPhysicalCanvasWidth(),
			isResponsiveEditing: unlock(
				select( blockEditorStore )
			).isResponsiveEditing(),
		};
	}, [] );

	// While the canvas is being resized, the editor store only receives the
	// width when the device type changes, so read the live size instead.
	const liveCanvasSize = useLiveCanvasSize();
	const canvasWidth = liveCanvasSize?.width ?? storedCanvasWidth;
	// A numeric height is only published for canvases with a constrained
	// height, so keep "auto" for the others.
	const canvasHeight =
		liveCanvasSize && typeof storedCanvasHeight === 'number'
			? liveCanvasSize.height
			: storedCanvasHeight;

	if ( canvasWidth === undefined ) {
		return null;
	}

	const { label, icon } = DEVICE_TYPE_METADATA[ deviceType ];
	// Allow a pixel of rounding difference between layout and the requested size.
	const isConstrained =
		physicalCanvasWidth !== undefined &&
		physicalCanvasWidth < canvasWidth - 1;
	let dimensions;
	if ( ! isConstrained ) {
		dimensions =
			typeof canvasHeight === 'number'
				? sprintf(
						// translators: 1: Canvas width in pixels. 2: Canvas height in pixels.
						__( '%1$d × %2$d' ),
						Math.round( canvasWidth ),
						Math.round( canvasHeight )
					)
				: sprintf(
						// translators: %d: Canvas width in pixels. "auto" means the height is unconstrained.
						__( '%d × auto' ),
						Math.round( canvasWidth )
					);
	}

	return (
		<Stack
			direction="row"
			align="center"
			gap="md"
			className="editor-viewport-status"
		>
			{ isResponsiveEditing && deviceType !== 'Desktop' && (
				<span className="editor-viewport-status__responsive-styles">
					{ __( 'Responsive styles' ) }
				</span>
			) }
			<Stack
				direction="row"
				align="center"
				gap="xs"
				className="editor-viewport-status__device"
			>
				<Icon icon={ icon } size={ 16 } />
				{ dimensions
					? sprintf(
							// translators: 1: Viewport type, e.g. "Tablet". 2: Canvas dimensions, e.g. "800 × 400".
							__( '%1$s (%2$s)' ),
							label,
							dimensions
						)
					: label }
			</Stack>
		</Stack>
	);
}
