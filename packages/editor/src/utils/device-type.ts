import { privateApis as globalStylesEnginePrivateApis } from '@wordpress/global-styles-engine';
import { __ } from '@wordpress/i18n';
import { desktop, tablet, mobile } from '@wordpress/icons';
import { unlock } from '../lock-unlock';
import type { DeviceType, ViewportSettings } from './types';

const {
	getViewportBreakpoints,
	getViewportBreakpointValueInPixels,
	getViewportPreviewSizes,
} = unlock( globalStylesEnginePrivateApis );

const VIEWPORT_KEY_BY_DEVICE_TYPE: Partial<
	Record< string, 'tablet' | 'mobile' >
> = {
	Tablet: 'tablet',
	Mobile: 'mobile',
};

const DESKTOP_DEVICE_TYPE: DeviceType = 'Desktop';
const TABLET_DEVICE_TYPE: DeviceType = 'Tablet';
const MOBILE_DEVICE_TYPE: DeviceType = 'Mobile';
const DEVICE_PREVIEW_WIDTH_OFFSET = 1;

/** Labels and icons shared by device preview controls and viewport status. */
export const DEVICE_TYPE_METADATA = {
	Desktop: { label: __( 'Desktop' ), icon: desktop },
	Tablet: { label: __( 'Tablet' ), icon: tablet },
	Mobile: { label: __( 'Mobile' ), icon: mobile },
};

/**
 * Maps a device preview type to its corresponding viewport style state. Used
 * when Responsive editing is enabled so the device preview drives which
 * viewport block style edits are applied to.
 */
export const VIEWPORT_STATE_BY_DEVICE_TYPE = {
	Desktop: 'default',
	Tablet: '@tablet',
	Mobile: '@mobile',
};

/**
 * Gets the most appropriate device type based on the canvas width.
 *
 * @param canvasWidth      The canvas width.
 * @param viewportSettings Optional viewport breakpoint settings.
 * @return The device type.
 */
export function getDeviceTypeByCanvasWidth(
	canvasWidth: number | string | undefined,
	viewportSettings?: ViewportSettings
): string {
	const width = getViewportBreakpointValueInPixels( canvasWidth );
	const breakpoints = getViewportBreakpoints( viewportSettings );

	// Mobile
	if (
		width &&
		width <= getViewportBreakpointValueInPixels( breakpoints.mobile )
	) {
		return MOBILE_DEVICE_TYPE;
	}
	// Tablet
	if (
		width &&
		width <= getViewportBreakpointValueInPixels( breakpoints.tablet )
	) {
		return TABLET_DEVICE_TYPE;
	}
	// Desktop
	return DESKTOP_DEVICE_TYPE;
}

/**
 * Gets the canvas width for a device preview. Uses the viewport's preview size
 * when the theme declares one. Otherwise, the preview is inset from its
 * breakpoint to avoid browser zoom rounding the iframe viewport outside the
 * intended media query.
 *
 * @param deviceType       The device type.
 * @param viewportSettings Optional viewport breakpoint settings.
 * @return The device preview width in pixels.
 */
export function getCanvasWidthByDeviceType(
	deviceType: DeviceType | string,
	viewportSettings?: ViewportSettings
): number | undefined {
	const viewportKey = VIEWPORT_KEY_BY_DEVICE_TYPE[ deviceType ];

	if ( ! viewportKey ) {
		return undefined;
	}

	const breakpoints = getViewportBreakpoints( viewportSettings );
	const width = getViewportBreakpointValueInPixels(
		breakpoints[ viewportKey ]
	);

	if ( width === undefined ) {
		return undefined;
	}

	const previewWidth = getViewportBreakpointValueInPixels(
		getViewportPreviewSizes( viewportSettings )[ viewportKey ]
	);

	// A preview at the breakpoint itself still needs the inset below.
	if ( previewWidth !== undefined && previewWidth < width ) {
		return previewWidth;
	}

	let lowerBreakpoint = 0;
	if ( deviceType === TABLET_DEVICE_TYPE ) {
		lowerBreakpoint =
			getViewportBreakpointValueInPixels( breakpoints.mobile ) ?? 0;
	}
	const offset = Math.min(
		DEVICE_PREVIEW_WIDTH_OFFSET,
		( width - lowerBreakpoint ) / 2
	);

	return width - offset;
}
