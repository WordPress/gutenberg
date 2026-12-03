import { useMemo } from '@wordpress/element';
import {
	getValueFromVariable,
	privateApis as globalStylesEnginePrivateApis,
} from '@wordpress/global-styles-engine';
import { unlock } from '../../lock-unlock';
import { getStyleLabel } from './style-labels';
import {
	formatStyleValue,
	formatBorderShorthand,
	formatBorderRadius,
	formatSpacingShorthand,
	formatBlockGap,
} from './format-style-value';
import type { ChangeRow, GlobalStylesConfig, ReviewRow } from './types';

const { resolveStyle } = unlock( globalStylesEnginePrivateApis );

/**
 * Turns a raw style value into readable text, using the row's `format` hint so
 * borders and spacing show as a single CSS value instead of a raw object.
 *
 * @param format  Optional format hint (`border`, `borderRadius`,
 *                `spacing`, `blockGap`).
 * @param value   The raw style value.
 * @param resolve Callback to resolve preset values (used for spacing).
 *
 * @return Readable text for the value.
 */
function formatReviewValue(
	format: string | undefined,
	value: unknown,
	resolve: ( val: unknown ) => unknown
): string {
	if ( format === 'border' ) {
		return formatBorderShorthand( value );
	}
	if ( format === 'borderRadius' ) {
		return formatBorderRadius( value );
	}
	if ( format === 'spacing' ) {
		return formatSpacingShorthand( value, resolve );
	}
	if ( format === 'blockGap' ) {
		return formatBlockGap( value, resolve );
	}
	return formatStyleValue( value );
}

/**
 * Adds display details to each change row: a readable label, the block type's
 * current Global Styles value, and readable versions of the current and new
 * values.
 *
 * @param rows     Grouped rows from `useChangesToPush`.
 * @param merged   Merged Global Styles config.
 * @param name     Block name.
 * @param elements Root-level element layers that paint the block,
 *                 low to high precedence (e.g. `[ 'button' ]`).
 *
 * @return Rows with `label`, `currentValue`, `formattedCurrentValue`
 *         and `formattedNewValue` added.
 */
export function useReviewRows(
	rows: Array< ChangeRow | object >,
	merged: GlobalStylesConfig,
	name: string,
	elements?: string[]
): ReviewRow[] {
	return useMemo( () => {
		// Swaps preset values (e.g. `var:preset|spacing|40`) for their real
		// size so spacing reads as a size rather than a preset name.
		const resolve = ( value: unknown ) =>
			getValueFromVariable(
				merged,
				name,
				value as Parameters< typeof getValueFromVariable >[ 2 ]
			);

		// Includes values the block type inherits from root and element styles.
		// Presets stay encoded so they show by name, like the new value.
		const { value: resolvedStyle } = resolveStyle( merged, {
			blockName: name,
			elements,
		} );

		return ( rows as ChangeRow[] ).map( ( row ) => {
			const currentValue = row.primaryPath.reduce< unknown >(
				( value, key ) =>
					( value as Record< string, unknown > | undefined )?.[ key ],
				resolvedStyle
			);
			return {
				...row,
				label: getStyleLabel( row.primaryPath ),
				currentValue,
				formattedCurrentValue: formatReviewValue(
					row.format,
					currentValue,
					resolve
				),
				formattedNewValue: formatReviewValue(
					row.format,
					row.newValue,
					resolve
				),
			};
		} );
	}, [ rows, merged, name, elements ] );
}
