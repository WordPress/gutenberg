import {
	getResponsiveMediaQueries,
	getViewportBreakpoints,
	getViewportBreakpointValueInPixels,
} from './utils/viewport';
import {
	getDuotoneFilter,
	getDuotoneStylesheet,
	getDuotoneUnsetStylesheet,
	resolveDuotoneColors,
} from './utils/duotone';
import { PRESET_METADATA } from './utils/common';
import { transformToStylesWithTextClipBase } from './core/render';
import { resolveStyle } from './resolve-style';
import { getVariationStyle } from './variation';
import { isZeroRotation } from './utils/transform';
import { lock } from './lock-unlock';

export const privateApis = {};
lock( privateApis, {
	getResponsiveMediaQueries,
	getViewportBreakpoints,
	getViewportBreakpointValueInPixels,
	getDuotoneFilter,
	getDuotoneStylesheet,
	getDuotoneUnsetStylesheet,
	resolveDuotoneColors,
	resolveStyle,
	getVariationStyle,
	PRESET_METADATA,
	transformToStylesWithTextClipBase,
	isZeroRotation,
} );
