import { useMemo } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import {
	getValueFromVariable,
	privateApis as globalStylesEnginePrivateApis,
	type GlobalStylesConfig,
} from '@wordpress/global-styles-engine';
import { unlock } from '../../lock-unlock';
import { getStyleLabel } from './style-labels';
import { getSiblingCurrentValue } from './sibling-styles';
import { getValueFromObjectPath } from './style-paths';
import {
	formatStyleValue,
	formatBorderShorthand,
	formatBorderRadius,
	formatSpacingShorthand,
	formatBlockGap,
} from './format-style-value';
import type { ChangeRow, ReviewRow, SiblingBlock } from './types';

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
	rows: ChangeRow[],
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

		return rows.map( ( row ) => {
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

/**
 * The sibling equivalent of `useReviewRows`.
 *
 * The "Current" column means something different here: rather than the block
 * type's Global Styles value, it's the value the siblings already share, or
 * `Varies` when they disagree. A sibling that sets nothing of its own falls
 * back to the block type's Global Styles value, which is what it renders with
 * and what Apply replaces.
 *
 * @param rows     Grouped rows from `useChangesToPush`.
 * @param siblings Siblings as `{ clientId, attributes }`.
 * @param merged   Merged Global Styles config, used to resolve presets.
 * @param name     Block name.
 * @param elements Root-level element layers that paint the block,
 *                 low to high precedence (e.g. `[ 'button' ]`).
 *
 * @return Rows with `label`, `currentValue`, `formattedCurrentValue`
 *         and `formattedNewValue` added.
 */
export function useSiblingReviewRows(
	rows: ChangeRow[],
	siblings: SiblingBlock[],
	merged: GlobalStylesConfig,
	name: string,
	elements?: string[]
): ReviewRow[] {
	return useMemo( () => {
		const resolve = ( value: unknown ) =>
			getValueFromVariable(
				merged,
				name,
				value as Parameters< typeof getValueFromVariable >[ 2 ]
			);

		// Presets stay encoded so they compare against the siblings' own
		// preset values, which are read in the same form.
		const { value: resolvedStyle } = resolveStyle( merged, {
			blockName: name,
			elements,
		} );
		const getInheritedValue = ( path: string[] ) =>
			getValueFromObjectPath( resolvedStyle, path );

		return rows.map( ( row ) => {
			const { value, varies } = getSiblingCurrentValue(
				row,
				siblings,
				getInheritedValue
			);

			return {
				...row,
				label: getStyleLabel( row.primaryPath ),
				currentValue: value,
				formattedCurrentValue: varies
					? // Shown when the siblings don't share one value.
						__( 'Varies' )
					: formatReviewValue( row.format, value, resolve ),
				formattedNewValue: formatReviewValue(
					row.format,
					row.newValue,
					resolve
				),
			};
		} );
	}, [ rows, siblings, merged, name, elements ] );
}
