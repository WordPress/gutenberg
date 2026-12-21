import type { Field } from '../../types';
import type { FieldType } from '../../types/private';

const isIntegerInRange = ( min: number, max: number ) => ( value: unknown ) =>
	Number.isInteger( value ) &&
	min <= ( value as number ) &&
	( value as number ) <= max;

// Checks for format keys that the controls read from a field of any type,
// such as a `text` field that uses the date control (`Edit: 'date'`).
const IS_VALID_FORMAT_VALUE: Record< string, ( value: unknown ) => boolean > = {
	// Day of the week, from 0 (Sunday) to 6 (Saturday).
	weekStartsOn: isIntegerInRange( 0, 6 ),
	// The range that `Number.prototype.toFixed()` accepts.
	decimals: isIntegerInRange( 0, 100 ),
	time: ( value ) => typeof value === 'string',
};

/**
 * Returns the format of a field: the defaults of its type, overridden by the
 * values the field sets. Fields can come from untyped code or serialized
 * data, so the values aren't trusted. An invalid value is replaced by the
 * type's default, or dropped when the type has no default for it. A value is
 * invalid when it fails the key's check, or, for a key without a check, when
 * it doesn't have the type of the default.
 *
 * @param field     The field to get the format for.
 * @param fieldType The type of the field.
 * @return The format, with a valid value for each key of the type's format.
 */
function getFormat< Item >(
	field: Field< Item >,
	fieldType: FieldType< Item >
) {
	const defaults: Record< string, unknown > = fieldType.format;
	const format: Record< string, unknown > = {
		...defaults,
		...field.format,
	};
	for ( const [ key, value ] of Object.entries( format ) ) {
		const isValid =
			IS_VALID_FORMAT_VALUE[ key ]?.( value ) ??
			( ! ( key in defaults ) ||
				typeof value === typeof defaults[ key ] );
		if ( isValid ) {
			continue;
		}
		if ( key in defaults ) {
			format[ key ] = defaults[ key ];
		} else {
			delete format[ key ];
		}
	}
	return format as FieldType< Item >[ 'format' ];
}

export default getFormat;
