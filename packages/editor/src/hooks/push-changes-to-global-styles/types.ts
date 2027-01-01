import type { GlobalStylesConfig } from '@wordpress/global-styles-engine';

export interface StylePathValue {
	path: string[];
	value: unknown;
}

export interface ChangeRow {
	id: string;
	primaryPath: string[];
	paths: StylePathValue[];
	presetAttributes: string[];
	newValue: unknown;
	format?: string;
}

export interface ReviewRow extends ChangeRow {
	label: string;
	currentValue: unknown;
	formattedCurrentValue: string;
	formattedNewValue: string;
}

export interface BorderSideValue {
	width?: string;
	style?: string;
	color?: string;
	[ key: string ]: unknown;
}

export interface BorderValue extends BorderSideValue {
	top?: BorderSideValue;
	right?: BorderSideValue;
	bottom?: BorderSideValue;
	left?: BorderSideValue;
	radius?: string | Record< string, string >;
}

export interface SpacingValue {
	top?: unknown;
	right?: unknown;
	bottom?: unknown;
	left?: unknown;
}

export interface BlockAttributesWithStyle {
	style?: {
		border?: BorderValue;
		[ key: string ]: unknown;
	};
	borderColor?: string;
	[ key: string ]: unknown;
}

export interface SiblingBlock {
	clientId: string;
	attributes: BlockAttributesWithStyle | null | undefined;
}

export type ApplyScope = 'global' | 'siblings';

export type BlockUserConfig = NonNullable<
	NonNullable< GlobalStylesConfig[ 'styles' ] >[ 'blocks' ]
>[ string ];
