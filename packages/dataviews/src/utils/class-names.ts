import clsx from 'clsx';
import type { ClassValue } from 'clsx';

/**
 * Maps the stable class names of this package (`dataviews-view-table`, …) to
 * the scoped class names of the CSS modules that style them.
 *
 * Elements keep their stable class names, which other code and themes target,
 * and get the scoped names next to them. A stable class name can be styled by
 * more than one module, such as a layout and the footer, so it maps to the
 * scoped names of every loaded module that styles it.
 */
const scopedClassNames = new Map< string, string[] >();

/**
 * Registers the class names of a CSS module. Call it next to the import of the
 * module, in the component that renders the elements it styles, so that the
 * class names are known before that component renders.
 *
 * @param styles The class names a CSS module exports.
 */
export function registerStyles( styles: Record< string, string > ) {
	for ( const [ name, scoped ] of Object.entries( styles ) ) {
		if ( scoped === name ) {
			continue;
		}
		const list = scopedClassNames.get( name );
		if ( ! list ) {
			scopedClassNames.set( name, [ scoped ] );
		} else if ( ! list.includes( scoped ) ) {
			list.push( scoped );
		}
	}
}

/**
 * Like `clsx`, and adds the scoped class names of the CSS modules that style
 * each stable class name.
 *
 * @param args Class names, as `clsx` takes them.
 * @return The class names, followed by their scoped class names.
 */
export function cx( ...args: ClassValue[] ): string {
	const className = clsx( ...args );
	if ( ! className || scopedClassNames.size === 0 ) {
		return className;
	}
	const result: string[] = [];
	for ( const name of className.split( ' ' ) ) {
		result.push( name );
		const scoped = scopedClassNames.get( name );
		if ( scoped ) {
			result.push( ...scoped );
		}
	}
	return result.join( ' ' );
}
