import type { Density, View } from '../types';

/**
 * Move the former layout-level density to the view before merging in defaults.
 * Leave unrelated layout options alone and preserve the original object when
 * it already uses the current format.
 *
 * @param view A view or a partial layer of view settings.
 * @return The normalized view settings.
 */
export function normalizeViewDensity( view: View ): View;
export function normalizeViewDensity(
	view: Record< string, unknown >
): Record< string, unknown >;
export function normalizeViewDensity( view: {
	layout?: { density?: Density };
	density?: Density;
} ) {
	if (
		! view?.layout ||
		typeof view.layout !== 'object' ||
		! ( 'density' in view.layout )
	) {
		return view;
	}
	const { layout, ...result } = view;
	const { density, ...options } = layout;
	if ( result.density === undefined && density !== undefined ) {
		result.density = density;
	}
	return Object.keys( options ).length
		? { ...result, layout: options }
		: result;
}
