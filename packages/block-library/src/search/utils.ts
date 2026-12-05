/**
 * Constants
 */
export const PC_WIDTH_DEFAULT = 50;
export const PX_WIDTH_DEFAULT = 350;
export const MIN_WIDTH = 220;

/**
 * Returns a boolean whether passed unit is percentage
 *
 * @param unit Block width unit.
 *
 * @return Whether unit is '%'.
 */
export function isPercentageUnit( unit?: string ): boolean {
	return unit === '%';
}

/**
 * Returns whether a Row sizes the block itself, because the block is set to
 * Fill or Fixed. A percentage width then stays on the inner wrapper and
 * resolves against the block, as it always has.
 *
 * @param selfStretch The block's `style.layout.selfStretch` value.
 *
 * @return Whether the parent layout sets the block's size.
 */
export function isSizedByParentLayout( selfStretch?: unknown ): boolean {
	return (
		selfStretch === 'fill' ||
		selfStretch === 'fixed' ||
		selfStretch === 'fixedNoShrink'
	);
}
