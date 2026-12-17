import { store as coreStore } from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import { useMemo } from '@wordpress/element';
import { GlobalStylesUI } from '@wordpress/global-styles-ui';
import { uploadMedia } from '@wordpress/media-utils';
import { GlobalStylesBlockLink } from './block-link';
import { useGlobalStyles } from './hooks';
import { useBufferedConfig } from './use-buffered-config';

interface ServerStyle {
	isGlobalStyles?: boolean;
}

interface GlobalStylesEditorSettings {
	styles?: ServerStyle[];
	__unstableResolvedAssets?: Record< string, unknown >;
	colors?: unknown[];
	gradients?: unknown[];
	__experimentalDiscussionSettings?: unknown;
	fontLibraryEnabled?: boolean;
	responsiveEditingEnabled?: boolean;
	blockStatesEditingEnabled?: boolean;
}

/**
 * Hook to fetch server CSS and settings for BlockEditorProvider that are not Global Styles.
 *
 * @param settings The editor settings object.
 */
function useServerData( settings?: GlobalStylesEditorSettings ) {
	const styles = settings?.styles;
	const __unstableResolvedAssets = settings?.__unstableResolvedAssets;
	const colors = settings?.colors;
	const gradients = settings?.gradients;
	const __experimentalDiscussionSettings =
		settings?.__experimentalDiscussionSettings;
	const fontLibraryEnabled = settings?.fontLibraryEnabled ?? true;
	const responsiveEditingEnabled = settings?.responsiveEditingEnabled ?? true;
	const blockStatesEditingEnabled =
		settings?.blockStatesEditingEnabled ?? true;

	const mediaUploadHandler = useSelect( ( select ) => {
		const { canUser } = select( coreStore );
		const canUserUploadMedia = canUser( 'create', {
			kind: 'postType',
			name: 'attachment',
		} );
		return canUserUploadMedia ? uploadMedia : undefined;
	}, [] );

	// Filter out global styles to get only server-provided styles
	const serverCSS = useMemo( () => {
		if ( ! styles ) {
			return [];
		}
		return styles.filter( ( style ) => ! style.isGlobalStyles );
	}, [ styles ] );

	// Create server settings object
	const serverSettings = useMemo( () => {
		return {
			__unstableResolvedAssets: __unstableResolvedAssets as Record<
				string,
				unknown
			>,
			settings: {
				color: {
					palette: {
						theme: colors ?? [],
					},
					gradients: {
						theme: gradients ?? [],
					},
					duotone: {
						theme: [],
					},
				},
			},
			__experimentalDiscussionSettings,
			mediaUpload: mediaUploadHandler,
		};
	}, [
		__unstableResolvedAssets,
		colors,
		gradients,
		__experimentalDiscussionSettings,
		mediaUploadHandler,
	] );

	return {
		serverCSS,
		serverSettings,
		fontLibraryEnabled,
		responsiveEditingEnabled,
		blockStatesEditingEnabled,
	};
}

export default function GlobalStylesUIWrapper( {
	path,
	onPathChange,
	settings,
	selectedViewport,
	showResponsiveStateControls = true,
}: {
	path?: string;
	onPathChange?: ( path: string ) => void;
	settings?: GlobalStylesEditorSettings;
	selectedViewport?: string;
	showResponsiveStateControls?: boolean;
} ) {
	const {
		user: userConfig,
		base: baseConfig,
		setUser: setUserConfig,
		isReady,
	} = useGlobalStyles();
	const [ bufferedConfig, setBufferedConfig ] = useBufferedConfig(
		userConfig,
		setUserConfig
	);
	const {
		serverCSS,
		serverSettings,
		fontLibraryEnabled,
		responsiveEditingEnabled,
		blockStatesEditingEnabled,
	} = useServerData( settings );

	// Show loading state while data is being fetched
	if ( ! isReady ) {
		return null;
	}

	return (
		<>
			<GlobalStylesUI
				value={ bufferedConfig }
				baseValue={ baseConfig || {} }
				onChange={ setBufferedConfig }
				path={ path }
				onPathChange={ onPathChange }
				fontLibraryEnabled={ fontLibraryEnabled }
				serverCSS={ serverCSS }
				serverSettings={ serverSettings }
				selectedViewport={ selectedViewport }
				showResponsiveStateControls={
					showResponsiveStateControls && responsiveEditingEnabled
				}
				showBlockStateControls={ blockStatesEditingEnabled }
			/>
			<GlobalStylesBlockLink
				path={ path }
				onPathChange={ onPathChange }
			/>
		</>
	);
}

export { useGlobalStyles, useStyle, useSetting } from './hooks';
