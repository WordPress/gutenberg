import { getBlockTypes, store as blocksStore } from '@wordpress/blocks';
import { useSelect } from '@wordpress/data';
import { useMemo } from '@wordpress/element';
import { generateGlobalStyles } from '@wordpress/global-styles-engine';
import { store as editorStore } from '../store';
import { useGlobalStyles } from '../components/global-styles';

/**
 * Returns the global styles output based on the provided global styles config.
 *
 * @param mergedConfig       The merged global styles config.
 * @param disableRootPadding Disable root padding styles.
 *
 * @return Array of stylesheets and settings.
 */
export function useGlobalStylesOutputWithConfig(
	mergedConfig: Parameters< typeof generateGlobalStyles >[ 0 ] = {},
	disableRootPadding = false
) {
	const { disableLayoutStyles, getBlockStyles } = useSelect( ( select ) => {
		const { getEditorSettings } = select( editorStore );
		const { getBlockStyles: getBlockStylesSelector } =
			select( blocksStore );
		const settings = getEditorSettings();
		return {
			disableLayoutStyles: !! settings?.disableLayoutStyles,
			getBlockStyles: getBlockStylesSelector,
		};
	}, [] );

	return useMemo( () => {
		if ( ! mergedConfig?.styles || ! mergedConfig?.settings ) {
			return [ [], {} ];
		}

		const blockTypes = getBlockTypes();

		return generateGlobalStyles( mergedConfig, blockTypes, {
			disableLayoutStyles,
			disableRootPadding,
			getBlockStyles,
		} );
	}, [
		mergedConfig,
		disableLayoutStyles,
		disableRootPadding,
		getBlockStyles,
	] );
}

/**
 * Returns the global styles output based on the current state of global styles config loaded in the editor context.
 *
 * @param disableRootPadding Disable root padding styles.
 *
 * @return Array of stylesheets and settings.
 */
export function useGlobalStylesOutput( disableRootPadding = false ) {
	const { merged: mergedConfig } = useGlobalStyles() as {
		merged: Parameters< typeof generateGlobalStyles >[ 0 ];
	};
	return useGlobalStylesOutputWithConfig( mergedConfig, disableRootPadding );
}
