import type { CSSProperties } from 'react';
import type { FocalPoint } from './types';

export function imageFillStyles(
	url?: string,
	focalPoint?: FocalPoint
): CSSProperties {
	return url
		? {
				objectPosition: focalPoint
					? `${ Math.round( focalPoint.x * 100 ) }% ${ Math.round(
							focalPoint.y * 100
						) }%`
					: `50% 50%`,
			}
		: {};
}
