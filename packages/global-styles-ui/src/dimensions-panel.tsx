import { privateApis as blockEditorPrivateApis } from '@wordpress/block-editor';
import { useContext, useMemo } from '@wordpress/element';
import { setSetting, setStyle } from '@wordpress/global-styles-engine';
import { GlobalStylesContext } from './context';
import { useStyle, useSetting } from './hooks';
import { unlock } from './lock-unlock';

const { useSettingsForBlockElement, DimensionsPanel: StylesDimensionsPanel } =
	unlock( blockEditorPrivateApis );

const DEFAULT_CONTROLS = {
	contentSize: true,
	wideSize: true,
	padding: true,
	margin: true,
	blockGap: true,
	height: true,
	minHeight: true,
	minWidth: true,
	width: true,
	childLayout: false,
};

export default function DimensionsPanel() {
	const { user, onChange: onGlobalStylesChange } =
		useContext( GlobalStylesContext );
	const [ style ] = useStyle( '', undefined, 'user', false );
	const [ inheritedStyle ] = useStyle( '', undefined, 'merged', false );
	const [ userSettings ] = useSetting( '', undefined, 'user' );
	const [ rawSettings ] = useSetting( '' );
	const settings = useSettingsForBlockElement( rawSettings );

	// These intermediary objects are needed because the "layout" property is stored
	// in settings rather than styles.
	const inheritedStyleWithLayout = useMemo( () => {
		return {
			...inheritedStyle,
			layout: settings.layout,
		};
	}, [ inheritedStyle, settings.layout ] );

	const styleWithLayout = useMemo( () => {
		return {
			...style,
			layout: userSettings.layout,
		};
	}, [ style, userSettings.layout ] );

	const onChange = ( newStyle: any ) => {
		const updatedStyle = { ...newStyle };
		delete updatedStyle.layout;
		// Build one user config so the style and layout updates do not
		// overwrite each other.
		let updatedUser = setStyle( user, '', updatedStyle );

		if ( newStyle.layout !== userSettings.layout ) {
			let updatedLayout = newStyle.layout;

			// Ensure any changes to layout definitions are not persisted.
			if ( updatedLayout?.definitions ) {
				updatedLayout = { ...updatedLayout };
				delete updatedLayout.definitions;
			}

			updatedUser = setSetting( updatedUser, 'layout', updatedLayout );
		}

		onGlobalStylesChange( updatedUser );
	};

	return (
		<StylesDimensionsPanel
			inheritedValue={ inheritedStyleWithLayout }
			value={ styleWithLayout }
			onChange={ onChange }
			settings={ settings }
			includeLayoutControls
			defaultControls={ DEFAULT_CONTROLS }
		/>
	);
}
