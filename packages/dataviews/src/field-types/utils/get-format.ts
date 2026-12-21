import type { Field } from '../../types';
import type { FieldType } from '../../types/private';

const isIntegerInRange = ( min: number, max: number ) => ( value: unknown ) =>
	Number.isInteger( value ) &&
	min <= ( value as number ) &&
	( value as number ) <= max;

// Stricter checks for format keys whose values have to be in a range. Every
// field type that has one of these keys uses it the same way.
const IS_VALID_FORMAT_VALUE: Record< string, ( value: unknown ) => boolean > = {
	// Day of the week, from 0 (Sunday) to 6 (Saturday).
	weekStartsOn: isIntegerInRange( 0, 6 ),
	// The range that `Number.prototype.toFixed()` accepts.
	decimals: isIntegerInRange( 0, 100 ),
};

/**
 * Returns the format of a field: the defaults of its type, overridden by the
 * values the field sets. A value that doesn't have the type of the default,
 * or that fails the key's check, is replaced by the default. Fields can come
 * from untyped code or serialized data, so the values aren't trusted.
 *
 * @param field     The field to get the format for.
 * @param fieldType The type of the field.
 * @return The format, with a valid value for each key of the type's format.
 */
function getFormat< Item >(
	field: Field< Item >,
	fieldType: FieldType< Item >
) {
	const format: Record< string, unknown > = {
		...fieldType.format,
		...field.format,
	};
	for ( const [ key, defaultValue ] of Object.entries( fieldType.format ) ) {
		const value = format[ key ];
		if (
			typeof value !== typeof defaultValue ||
			IS_VALID_FORMAT_VALUE[ key ]?.( value ) === false
		) {
			format[ key ] = defaultValue;
		}
	}
	return format as FieldType< Item >[ 'format' ];
}

export default getFormat;
