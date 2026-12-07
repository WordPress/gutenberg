import type { CSSProperties } from 'react';
import { __experimentalGetSpacingClassesAndStyles as getSpacingClassesAndStyles } from '@wordpress/block-editor';
import { isRTL } from '@wordpress/i18n';
import type { DropCapOptions, ParagraphAttributes } from './types';

export const DROP_CAP_PRESETS = [
	'small',
	'large',
	'raised',
	'hanging',
] as const;

export const RESET_DROP_CAP = {
	dropCap: false,
	dropCapOptions: undefined,
};

// Block attribute filters and store actions can bypass schema validation.
export function getDropCapOptions( value: unknown ): DropCapOptions {
	if ( ! value || typeof value !== 'object' || Array.isArray( value ) ) {
		return {};
	}

	const { preset, color, backgroundColor, borderRadius } =
		value as DropCapOptions;
	return {
		preset: DROP_CAP_PRESETS.includes( preset! ) ? preset : undefined,
		color: typeof color === 'string' ? color : undefined,
		backgroundColor:
			typeof backgroundColor === 'string' ? backgroundColor : undefined,
		borderRadius:
			typeof borderRadius === 'number' &&
			Number.isFinite( borderRadius ) &&
			borderRadius >= 0
				? borderRadius
				: undefined,
	};
}

export function getDropCapStyles(
	attributes: ParagraphAttributes
): CSSProperties & Record< string, string | undefined > {
	const { preset, color, backgroundColor, borderRadius } = getDropCapOptions(
		attributes.dropCapOptions
	);
	const styles: CSSProperties & Record< string, string | undefined > = {
		'--wp--drop-cap--color': color,
		'--wp--drop-cap--background-color': backgroundColor,
		'--wp--drop-cap--border-radius':
			borderRadius === undefined ? undefined : `${ borderRadius }px`,
	};
	if ( preset !== 'hanging' ) {
		return styles;
	}
	const { style } = getSpacingClassesAndStyles( {
		style: { spacing: attributes.style?.spacing },
	} );
	const isRtl =
		( attributes.direction ?? ( isRTL() ? 'rtl' : 'ltr' ) ) === 'rtl';
	const side = isRtl ? 'paddingRight' : 'paddingLeft';
	const toLength = ( value: unknown ) =>
		typeof value === 'number' || value === '0' ? `${ value }px` : value;
	const reserve = ( value: unknown ) => `max(6.72em, ${ toLength( value ) })`;
	// Explicit spacing must leave room for the initial too. Replace the key the spacing support
	// writes, so the editor and save merges keep one declaration instead of racing two.
	if (
		typeof style[ side ] === 'string' ||
		typeof style[ side ] === 'number'
	) {
		styles[ side ] = reserve( style[ side ] );
	} else if (
		typeof style.padding === 'string' ||
		typeof style.padding === 'number'
	) {
		const value = toLength( style.padding );
		styles.padding = isRtl
			? `${ value } ${ reserve( value ) } ${ value } ${ value }`
			: `${ value } ${ value } ${ value } ${ reserve( value ) }`;
	}
	return styles;
}
