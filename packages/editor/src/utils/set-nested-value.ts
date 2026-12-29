type PathKey = string | number;

/**
 * Sets the value at path of object.
 * If a portion of path doesn’t exist, it’s created.
 * Arrays are created for missing index properties while objects are created
 * for all other missing properties.
 *
 * This function intentionally mutates the input object.
 *
 * Inspired by _.set().
 *
 * @see https://lodash.com/docs/4.17.15#set
 *
 * @todo Needs to be deduplicated with its copy in `@wordpress/core-data`.
 *
 * @param object Object to modify
 * @param path   Path of the property to set.
 * @param value  Value to set.
 */
export default function setNestedValue< T extends Record< PathKey, unknown > >(
	object: T,
	path: PathKey[],
	value: unknown
): T {
	if ( ! object || typeof object !== 'object' ) {
		return object;
	}

	path.reduce< Record< PathKey, unknown > >( ( acc, key, idx ) => {
		if ( acc[ key ] === undefined ) {
			if ( Number.isInteger( path[ idx + 1 ] ) ) {
				acc[ key ] = [];
			} else {
				acc[ key ] = {};
			}
		}
		if ( idx === path.length - 1 ) {
			acc[ key ] = value;
		}
		return acc[ key ] as Record< PathKey, unknown >;
	}, object );

	return object;
}
