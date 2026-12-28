/**
 * Rich text anywhere in a block's attributes.
 *
 * A block can keep rich text inside an array or object attribute, as a table
 * does with its cells. A field is named by its attribute path, the keys
 * joined by dots: `content`, `body.0.cells.1.content`. That is also the
 * identifier the Table block gives each cell's `RichText`, so one string
 * names the field for the block, the block selection, the annotations API and
 * a note's payload.
 */
import { RichTextData } from '@wordpress/rich-text';

type Attributes = Record< string, any >;

/** The attribute that holds markers and note links, not text. */
const METADATA_KEY = 'metadata';

/**
 * Whether a value can hold fields of its own.
 *
 * @param value Attribute value.
 * @return True for an array or a plain object.
 */
export function isAttributeContainer(
	value: unknown
): value is Record< string, unknown > {
	return (
		Array.isArray( value ) ||
		( !! value &&
			typeof value === 'object' &&
			! ( value instanceof RichTextData ) &&
			Object.getPrototypeOf( value ) === Object.prototype )
	);
}

/**
 * Read a field by its attribute path.
 *
 * @param attributes Block attributes.
 * @param path       Attribute name, or a path into one.
 * @return The value, or undefined when the path leads nowhere.
 */
export function getAttributeAtPath(
	attributes: Attributes | null | undefined,
	path: string | null | undefined
): any {
	if ( ! attributes || ! path ) {
		return undefined;
	}
	if ( Object.hasOwn( attributes, path ) ) {
		return attributes[ path ];
	}
	let value: unknown = attributes;
	for ( const key of path.split( '.' ) ) {
		if (
			! isAttributeContainer( value ) ||
			! Object.hasOwn( value, key )
		) {
			return undefined;
		}
		value = value[ key ];
	}
	return value;
}

/**
 * The attribute update that writes a field by its path. Everything outside
 * the path keeps its identity.
 *
 * @param attributes Block attributes.
 * @param path       Attribute name, or a path into one that exists.
 * @param value      New value.
 * @return Partial attributes for `updateBlockAttributes`.
 */
export function setAttributeAtPath(
	attributes: Attributes | null | undefined,
	path: string,
	value: unknown
): Attributes {
	const keys = path.split( '.' );
	if (
		keys.length === 1 ||
		( attributes && Object.hasOwn( attributes, path ) )
	) {
		return { [ path ]: value };
	}
	if ( getAttributeAtPath( attributes, path ) === undefined ) {
		return {};
	}
	const write = ( container: any, depth: number ): any => {
		if ( depth === keys.length ) {
			return value;
		}
		const copy = Array.isArray( container )
			? [ ...container ]
			: { ...container };
		const key = keys[ depth ] as keyof typeof copy;
		copy[ key ] = write( container[ key ], depth + 1 );
		return copy;
	};
	return {
		[ keys[ 0 ] ]: write( attributes![ keys[ 0 ] ], 1 ),
	};
}

/**
 * Visit every field that can hold a marker: rich text and strings, at any
 * depth, in document order. `metadata` is left out: what it holds is about
 * the block, a pending proposal's text included.
 *
 * @param attributes Block attributes.
 * @param visit      Called with each field's path and value. Returning true
 *                   stops the walk.
 * @return True when the walk was stopped.
 */
export function someTextField(
	attributes: Attributes | null | undefined,
	visit: ( path: string, value: string | RichTextData ) => boolean | void
): boolean {
	const walk = ( value: unknown, path: string ): boolean => {
		if ( typeof value === 'string' || value instanceof RichTextData ) {
			return visit( path, value ) === true;
		}
		return (
			isAttributeContainer( value ) &&
			Object.keys( value ).some( ( key ) =>
				walk( value[ key ], `${ path }.${ key }` )
			)
		);
	};
	return Object.keys( attributes ?? {} ).some(
		( key ) => key !== METADATA_KEY && walk( attributes![ key ], key )
	);
}
