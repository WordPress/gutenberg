import type { CellVerticalAlignment } from './types';

/**
 * Normalize the rowspan/colspan value.
 * Returns undefined if the parameter is not a positive number
 * or the default value (1) for rowspan/colspan.
 *
 * @param rowColSpan rowspan/colspan value.
 *
 * @return normalized rowspan/colspan value.
 */
export function normalizeRowColSpan(
	rowColSpan: string | number | null | undefined
): string | undefined {
	const parsedValue = parseInt( String( rowColSpan ), 10 );
	if ( ! Number.isInteger( parsedValue ) ) {
		return undefined;
	}
	return parsedValue < 0 || parsedValue === 1
		? undefined
		: parsedValue.toString();
}

/**
 * Normalize a cell vertical alignment value.
 * Returns undefined when the value is not one of the supported alignments.
 *
 * @param value Vertical alignment value.
 *
 * @return Normalized vertical alignment value, or undefined.
 */
export function normalizeVerticalAlignment(
	value: unknown
): CellVerticalAlignment | undefined {
	if ( value === 'top' || value === 'center' || value === 'bottom' ) {
		return value;
	}
	return undefined;
}
