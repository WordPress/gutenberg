import type { Field } from '../../types';
import type { FieldType } from '../../types/private';

// Stricter checks for format keys whose values have to be in a range. Every
// field type that has one of these keys uses it the same way.
const IS_VALID_FORMAT_VALUE: Record< string, ( value: unknown ) => boolean > = {
	// Day of the week, from 0 (Sunday) to 6 (Saturday).
	weekStartsOn: ( value ) =>
		Number.isInteger( value ) &&
		( value as number ) >= 0 &&
		( value as number ) <= 6,
	// The range that `Number.prototype.toFixed()` accepts.
	decimals: ( value ) =>
		Number.isInteger( value ) &&
		( value as number ) >= 0 &&
		( value as number ) <= 100,
};

/**
 * Returns the format of a field: the defaults of its type, with each value
 * that the field sets and that is valid. A value is valid when it has the
 * same type as the default and passes the key's check, if there is one.
 * Fields can come from untyped code or serialized data, so the values aren't
 * trusted.
 *
 * @param field     The field to get the format for.
 * @param fieldType The type of the field.
 * @return The format, with a valid value for each key of the type's format.
 */
function getFormat< Item >(
	field: Field< Item >,
	fieldType: FieldType< Item >
) {
	const fieldFormat: Record< string, unknown > =
		typeof field.format === 'object' &&
		field.format !== null &&
		! Array.isArray( field.format )
			? field.format
			: {};
	const format: Record< string, unknown > = { ...fieldFormat };
	for ( const [ key, defaultValue ] of Object.entries( fieldType.format ) ) {
		const value = fieldFormat[ key ];
		const isValid =
			typeof value === typeof defaultValue &&
			( IS_VALID_FORMAT_VALUE[ key ]?.( value ) ?? true );
		format[ key ] = isValid ? value : defaultValue;
	}
	return format as FieldType< Item >[ 'format' ];
}

export default getFormat;
