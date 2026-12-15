import { useCallback, useContext, useMemo } from '@wordpress/element';
import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { __ } from '@wordpress/i18n';
import {
	getResolvedValue,
	getStyle,
	setStyle,
	getSetting,
	setSetting,
	mergeGlobalStyles,
} from '@wordpress/global-styles-engine';
import type {
	GlobalStylesConfig,
	StyleVariation,
} from '@wordpress/global-styles-engine';
import { GlobalStylesContext } from './context';
import { removePropertiesFromObject, isVariationWithProperties } from './utils';

/**
 * Hook to get and set style values with memoization.
 *
 * @param path               The path to the style value.
 * @param blockName          The name of the block, if applicable.
 * @param readFrom           Which source to read from: "base" (theme), "user" (customizations), or "merged" (final result). Defaults to "merged".
 * @param shouldDecodeEncode Whether to decode and encode the style value.
 * @param state              Optional style state path. Supports viewport states (e.g. `@mobile`),
 *                           pseudo-selector states (e.g. `:hover`) or both (e.g. `@mobile.:hover`).
 *                           Pseudo selectors are always read/written as nested keys.
 * @return An array containing the style value and a function to set the style
 * value.
 *
 * @example
 * const [ color, setColor ] = useStyle<string>( 'color.text', 'core/button', 'merged' );
 * const [ hoverColor, setHoverColor ] = useStyle<string>( 'color.text', 'core/button', 'user', true, ':hover' );
 */
export function useStyle< T = any >(
	path: string,
	blockName?: string,
	readFrom: 'base' | 'user' | 'merged' = 'merged',
	shouldDecodeEncode: boolean = true,
	state?: string
) {
	const { user, base, merged, onChange } = useContext( GlobalStylesContext );
	const statePathParts = state?.split( '.' ).filter( Boolean ) ?? [];
	const pseudoSelectorState = statePathParts.find( ( value ) =>
		value.startsWith( ':' )
	);
	const statePathWithoutPseudo = statePathParts
		.filter( ( value ) => ! value.startsWith( ':' ) )
		.join( '.' );
	const stylePath = [ path, statePathWithoutPseudo ]
		.filter( Boolean )
		.join( '.' );

	let sourceValue = merged;
	if ( readFrom === 'base' ) {
		sourceValue = base;
	} else if ( readFrom === 'user' ) {
		sourceValue = user;
	}

	const styleValue = useMemo< T | undefined >( () => {
		const rawValue = getStyle< T >(
			sourceValue,
			stylePath,
			blockName,
			shouldDecodeEncode
		);
		if ( pseudoSelectorState ) {
			return (
				( rawValue as Record< string, T | undefined > )?.[
					pseudoSelectorState
				] ?? ( {} as T )
			);
		}
		return rawValue;
	}, [
		sourceValue,
		stylePath,
		blockName,
		shouldDecodeEncode,
		pseudoSelectorState,
	] );

	const setStyleValue = useCallback(
		( newValue: T | undefined ) => {
			let valueToSet: any = newValue;
			if ( pseudoSelectorState ) {
				const fullCurrentValue = getStyle(
					user,
					stylePath,
					blockName,
					false
				);
				valueToSet = {
					...( fullCurrentValue as object ),
					[ pseudoSelectorState ]: newValue,
				};
			}
			const newGlobalStyles = setStyle< any >(
				user,
				stylePath,
				valueToSet,
				blockName
			);
			onChange( newGlobalStyles );
		},
		[ user, onChange, stylePath, blockName, pseudoSelectorState ]
	);

	return [ styleValue, setStyleValue ] as const;
}

/**
 * Hook to get and set setting values with memoization.
 *
 * @param path      The path to the setting value.
 * @param blockName The name of the block, if applicable.
 * @param readFrom  Which source to read from: "base" (theme), "user" (customizations), or "merged" (final result). Defaults to "merged".
 * @return An array containing the setting value and a function to set the
 * setting value.
 *
 * @example
 * const [ fontSize, setFontSize ] = useSetting<string>( 'fontSize', 'core/button', 'merged' );
 */
export function useSetting< T = any >(
	path: string,
	blockName?: string,
	readFrom: 'base' | 'user' | 'merged' = 'merged'
) {
	const { user, base, merged, onChange } = useContext( GlobalStylesContext );

	let sourceValue = merged;
	if ( readFrom === 'base' ) {
		sourceValue = base;
	} else if ( readFrom === 'user' ) {
		sourceValue = user;
	}
	const settingValue = useMemo(
		() => getSetting< T >( sourceValue, path, blockName ),
		[ sourceValue, path, blockName ]
	);

	const setSettingValue = useCallback(
		( newValue: T | undefined ) => {
			const newGlobalStyles = setSetting< T >(
				user,
				path,
				newValue,
				blockName
			);
			onChange( newGlobalStyles );
		},
		[ user, onChange, path, blockName ]
	);

	return [ settingValue, setSettingValue ] as const;
}

const EMPTY_ARRAY: StyleVariation[] = [];

/**
 * Checks whether a style variation is empty.
 * @param root0
 * @param root0.title
 * @param root0.settings
 * @param root0.styles
 */
function hasThemeVariation( {
	title,
	settings,
	styles,
}: StyleVariation ): boolean {
	return (
		title === __( 'Default' ) ||
		Object.keys( settings || {} ).length > 0 ||
		Object.keys( styles || {} ).length > 0
	);
}

/**
 * Merges each variation with the user config, after removing the specified
 * properties from the user config. When a variation holds only those
 * properties, choosing its result replaces them and keeps the rest of the
 * user's styles. A variation without its own title or description takes the
 * user config's, so set both to clear them (see `filterVariationByProperties`).
 *
 * @param variations The variations to merge.
 * @param properties The properties the variations replace.
 */
export function useMergeStyleVariationsWithUserConfig(
	variations: StyleVariation[],
	properties: string[]
): StyleVariation[] {
	const { user: userVariation } = useContext( GlobalStylesContext );

	return useMemo( () => {
		const userVariationWithoutProperties = removePropertiesFromObject(
			structuredClone( userVariation ),
			properties
		);

		return variations.map( ( variation ) =>
			mergeGlobalStyles( userVariationWithoutProperties, variation )
		);
	}, [ variations, properties, userVariation ] );
}

/**
 * Fetches the current theme style variations that contain only the specified properties
 * and merges them with the user config.
 * @param properties
 */
export function useCurrentMergeThemeStyleVariationsWithUserConfig(
	properties: string[] = []
): StyleVariation[] {
	const { variationsFromTheme } = useSelect( ( select ) => {
		const _variationsFromTheme =
			select(
				coreStore
			).__experimentalGetCurrentThemeGlobalStylesVariations?.();

		return {
			variationsFromTheme: _variationsFromTheme || EMPTY_ARRAY,
		};
	}, [] );

	const variations = useMemo(
		() => [
			{ title: __( 'Default' ) },
			...( variationsFromTheme as StyleVariation[] ).filter(
				( variation ) =>
					isVariationWithProperties( variation, properties )
			),
		],
		[ properties, variationsFromTheme ]
	);

	const mergedVariations = useMergeStyleVariationsWithUserConfig(
		variations,
		properties
	);

	return useMemo(
		() => mergedVariations.filter( hasThemeVariation ),
		[ mergedVariations ]
	);
}

/**
 * Resolves `ref` pointers and theme-relative (`file:./…`) URLs in a style
 * object's `background` sub-tree, for display. The Global Styles screens
 * render inside the package's own public `BlockEditorProvider`, which strips
 * the Symbol-keyed settings the background panel would otherwise resolve
 * these against, so the screens resolve them before passing styles down.
 *
 * @param style A style object whose `background` values may contain `ref`
 *              pointers or theme-relative URLs.
 * @return The style object with its `background` values resolved.
 */
export function useStyleWithResolvedBackground(
	style: GlobalStylesConfig[ 'styles' ]
) {
	const { merged } = useContext( GlobalStylesContext );
	return useMemo( () => {
		if ( ! style?.background ) {
			return style;
		}
		const tree = { styles: merged?.styles, _links: merged?._links };
		const background: Record< string, any > = {};
		for ( const [ key, value ] of Object.entries(
			style.background as Record< string, any >
		) ) {
			// getResolvedValue writes the resolved URL onto the object it is
			// given: pass a copy so the context config keeps its
			// theme-relative path.
			background[ key ] = getResolvedValue(
				value && typeof value === 'object' ? { ...value } : value,
				tree
			);
		}
		return { ...style, background };
	}, [ style, merged ] );
}

/**
 * Whether the current user may edit custom CSS in Global Styles.
 *
 * The capability is reported as a link on the global styles record rather
 * than as a user capability.
 */
export function useCanEditCSS(): boolean {
	return useSelect( ( select ) => {
		const { getEntityRecord, __experimentalGetCurrentGlobalStylesId } =
			select( coreStore );

		const globalStylesId = __experimentalGetCurrentGlobalStylesId();
		const globalStyles = globalStylesId
			? getEntityRecord( 'root', 'globalStyles', globalStylesId )
			: undefined;

		return !! ( globalStyles as GlobalStylesConfig )?._links?.[
			'wp:action-edit-css'
		];
	}, [] );
}
