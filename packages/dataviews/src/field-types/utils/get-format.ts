import type { Field } from '../../types';
import type { FieldType } from '../../types/private';

// Returns the value as an integer from `min` to `max`, or `undefined`. A
// numeric string such as `'3'` is converted, since fields can come from
// serialized data.
const toIntegerInRange = ( min: number, max: number ) => ( value: unknown ) => {
	const number =
		typeof value === 'string' && value.trim() !== ''
			? Number( value )
			: value;
	return Number.isInteger( number ) &&
		min <= ( number as number ) &&
		( number as number ) <= max
		? number
		: undefined;
};

// Format keys with their own checks. Each function returns the valid value,
// or `undefined`. The controls read the first three from a field of any type,
// such as a `text` field that uses the date control (`Edit: 'date'`).
const PARSE_FORMAT_VALUE: Record< string, ( value: unknown ) => unknown > = {
	// Day of the week, from 0 (Sunday) to 6 (Saturday).
	weekStartsOn: toIntegerInRange( 0, 6 ),
	// The range that `Number.prototype.toFixed()` accepts.
	decimals: toIntegerInRange( 0, 100 ),
	time: ( value ) => ( typeof value === 'string' ? value : undefined ),
	// `false` and `null` aren't valid values, but before these checks they
	// showed no separator. Keep that, so code that passes them doesn't break.
	separatorThousand: ( value ) => {
		if ( value === false || value === null ) {
			return '';
		}
		return typeof value === 'string' ? value : undefined;
	},
};

/**
 * Returns the format of a field: the defaults of its type, overridden by the
 * values the field sets. Fields can come from untyped code or serialized
 * data, so the values aren't trusted. An invalid value is replaced by the
 * type's default, or dropped when the type has no default for it. The keys
 * that the controls read have their own checks. Any other key that the type
 * defines must have the same type as the default.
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
		const parse =
			PARSE_FORMAT_VALUE[ key ] ??
			( () =>
				! ( key in defaults ) || typeof value === typeof defaults[ key ]
					? value
					: undefined );
		const parsedValue = parse( value );
		if ( parsedValue !== undefined ) {
			format[ key ] = parsedValue;
		} else if ( key in defaults ) {
			format[ key ] = defaults[ key ];
		} else {
			delete format[ key ];
		}
	}
	return format as FieldType< Item >[ 'format' ];
}

export default getFormat;
