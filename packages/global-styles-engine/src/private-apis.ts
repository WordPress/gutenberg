import {
	getResponsiveMediaQueries,
	getViewportBreakpoints,
	getViewportBreakpointValueInPixels,
} from './utils/viewport';
import {
	getDuotoneFilter,
	getDuotoneStylesheet,
	getDuotoneUnsetStylesheet,
} from './utils/duotone';
import { transformToStylesWithTextClipBase } from './core/render';
import { resolveStyle } from './resolve-style';
import { getVariationStyle } from './variation';
import { getGlobalStylesChangeGroups } from './utils/get-global-styles-changes';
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
	resolveStyle,
	getVariationStyle,
	transformToStylesWithTextClipBase,
	getGlobalStylesChangeGroups,
	isZeroRotation,
} );
