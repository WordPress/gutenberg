import {
	createContext,
	useContext,
	useLayoutEffect,
	useMemo,
	useState,
} from '@wordpress/element';

/**
 * Lets editors supply the element whose styles should be used for color previews.
 * A new context value tells controls to read the computed colors again.
 */
export const ColorPreviewContext = createContext<
	{ scope: Element } | null | undefined
>( undefined );

/**
 * Resolves CSS colors for display in controls outside the styled content.
 * Callers still use the original values for selection and changes.
 *
 * @param values Colors to preview. Memoize this array across renders.
 * @return A map from original values to computed preview colors.
 */
export function useColorPreviews( values: ( string | undefined )[] ) {
	const source = useContext( ColorPreviewContext );
	const [ previews, setPreviews ] = useState< Map< string, string > >();

	useLayoutEffect( () => {
		const scope = source?.scope;
		const view = scope?.ownerDocument.defaultView;
		const dynamicColors = values.filter(
			( value ): value is string =>
				typeof value === 'string' &&
				/\b(?:var|light-dark|color-mix)\(/i.test( value )
		);
		if ( ! scope?.isConnected || ! view || ! dynamicColors.length ) {
			setPreviews( undefined );
			return;
		}

		const probe = scope.ownerDocument.createElement( 'span' );
		probe.style.setProperty( 'display', 'none', 'important' );
		probe.style.forcedColorAdjust = 'none';
		scope.appendChild( probe );
		try {
			const computed = view.getComputedStyle( probe );
			const resolved = new Map< string, string >();
			for ( const value of new Set( dynamicColors ) ) {
				probe.style.color = '';
				probe.style.backgroundColor = '';
				probe.style.color = value;
				probe.style.backgroundColor = value;
				// When a variable is missing or resolves to something other
				// than a color, color inherits while background-color does not.
				// Checking both also lets us keep a valid transparent color.
				if (
					probe.style.color &&
					computed.color &&
					computed.color === computed.backgroundColor
				) {
					resolved.set( value, computed.color );
				}
			}
			setPreviews( resolved );
		} finally {
			probe.remove();
		}
	}, [ source, values ] );

	return previews;
}

export function useColorPreview( value: string | undefined ) {
	const values = useMemo( () => [ value ], [ value ] );
	const previews = useColorPreviews( values );
	return value ? previews?.get( value ) : undefined;
}
