import { useEffect } from '@wordpress/element';
import { useSelect, useDispatch } from '@wordpress/data';
import { store as editorStore } from '../../store';
import { useGlobalStylesOutput } from '../../hooks/use-global-styles-output';

function useGlobalStylesRenderer( disableRootPadding?: boolean ) {
	const [ styles, settings ] = useGlobalStylesOutput( disableRootPadding );
	const { getEditorSettings } = useSelect( editorStore );
	const { updateEditorSettings } = useDispatch( editorStore );

	useEffect( () => {
		if ( ! styles || ! settings ) {
			return;
		}

		const currentStoreSettings = getEditorSettings();
		const nonGlobalStyles = (
			Object.values( currentStoreSettings.styles ?? [] ) as Array< {
				isGlobalStyles?: boolean;
			} >
		 ).filter( ( style ) => ! style.isGlobalStyles );
		updateEditorSettings( {
			...currentStoreSettings,
			styles: [
				...nonGlobalStyles,
				...( styles as Array< Record< string, unknown > > ),
			],
			__experimentalFeatures: settings,
		} );
	}, [ styles, settings, updateEditorSettings, getEditorSettings ] );
}

export function GlobalStylesRenderer( {
	disableRootPadding,
}: {
	disableRootPadding?: boolean;
} ) {
	useGlobalStylesRenderer( disableRootPadding );

	return null;
}
