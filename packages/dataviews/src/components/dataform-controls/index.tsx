import type { ComponentType } from 'react';
import type { DataFormControlProps, Field, EditConfig } from '../../types';
import checkbox from './checkbox';
import combobox from './combobox';
import datetime from './datetime';
import date from './date';
import adaptiveSelect from './adaptive-select';
import email from './email';
import telephone from './telephone';
import url from './url';
import integer from './integer';
import number from './number';
import radio from './radio';
import select from './select';
import text from './text';
import time from './time';
import toggle from './toggle';
import textarea from './textarea';
import toggleGroup from './toggle-group';
import array from './array';
import color from './color';
import password from './password';
import hasElements from '../../field-types/utils/has-elements';

interface FormControls {
	[ key: string ]: ComponentType< DataFormControlProps< any > >;
}

const FORM_CONTROLS: FormControls = {
	adaptiveSelect,
	array,
	checkbox,
	color,
	combobox,
	datetime,
	date,
	email,
	telephone,
	url,
	integer,
	number,
	password,
	radio,
	select,
	text,
	time,
	toggle,
	textarea,
	toggleGroup,
};

// The controls provided by this package. They only read the item through the
// `getValue`, `setValue` and `isDisabled` callbacks of their field, which is
// what lets `DataForm` skip re-rendering them when the result of those
// callbacks did not change. A control provided by the consumer can read
// anything from the item, so it is re-rendered whenever the item changes.
const BUILT_IN_CONTROLS = new WeakSet< object >(
	Object.values( FORM_CONTROLS )
);

/**
 * Whether the control is one of the controls provided by this package.
 *
 * @param control The control.
 * @return Whether the control is provided by this package.
 */
export function isBuiltInControl(
	control: ComponentType< DataFormControlProps< any > > | null
): boolean {
	return !! control && BUILT_IN_CONTROLS.has( control );
}

function isEditConfig( value: any ): value is EditConfig {
	return (
		value && typeof value === 'object' && typeof value.control === 'string'
	);
}

function createConfiguredControl( config: EditConfig ) {
	const { control, ...controlConfig } = config;
	const BaseControlType = getControlByType( control );
	if ( BaseControlType === null ) {
		return null;
	}

	const ConfiguredControl = function < Item >(
		props: DataFormControlProps< Item >
	) {
		return <BaseControlType { ...props } config={ controlConfig } />;
	};
	// A built-in control with some configuration is still a built-in control.
	BUILT_IN_CONTROLS.add( ConfiguredControl );
	return ConfiguredControl;
}

export function getControl< Item >(
	field: Field< Item >,
	fallback: string | null
): ComponentType< DataFormControlProps< Item > > | null {
	if ( typeof field.Edit === 'function' ) {
		return field.Edit;
	}

	if ( typeof field.Edit === 'string' ) {
		return getControlByType( field.Edit );
	}

	if ( isEditConfig( field.Edit ) ) {
		return createConfiguredControl( field.Edit );
	}

	if ( hasElements( field ) && field.type !== 'array' ) {
		return getControlByType( 'adaptiveSelect' );
	}

	if ( fallback === null ) {
		return null;
	}

	return getControlByType( fallback );
}

export function getControlByType( type: string ) {
	if ( Object.keys( FORM_CONTROLS ).includes( type ) ) {
		return FORM_CONTROLS[ type ];
	}

	return null;
}
