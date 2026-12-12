import {
	getBorderBoxPointTransform,
	getViewportVectorTransform,
	isStyleTransformAxisAligned,
} from './transforms';
import { isSafari } from './is-safari';
import { lock } from './lock-unlock';

const lockedApis = {
	getBorderBoxPointTransform,
	getViewportVectorTransform,
	isStyleTransformAxisAligned,
	isSafari,
};

export type DOMPrivateApis = typeof lockedApis;

/**
 * Private `@wordpress/dom` APIs.
 *
 * @ignore
 */
export const privateApis = {};
lock( privateApis, lockedApis );
