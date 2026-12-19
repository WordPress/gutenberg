import { Stack } from '@wordpress/ui';
import { __ } from '@wordpress/i18n';
import { styles } from '@wordpress/icons';
import { useSelect } from '@wordpress/data';
import { store as preferencesStore } from '@wordpress/preferences';
import { store as interfaceStore } from '@wordpress/interface';
import PluginSidebar from '../plugin-sidebar';
import WelcomeGuideStyles from './welcome-guide';
import { useGlobalStylesPanel } from './panel';

export default function GlobalStylesSidebar() {
	const { isActive, isDistractionFree } = useSelect( ( select ) => {
		return {
			isActive:
				'edit-site/global-styles' ===
				select( interfaceStore ).getActiveComplementaryArea( 'core' ),
			isDistractionFree: select( preferencesStore ).get(
				'core',
				'distractionFree'
			),
		};
	}, [] );
	const { actions, content } = useGlobalStylesPanel( {
		isActive,
		restoresListView: true,
	} );

	return (
		<>
			<PluginSidebar
				name="global-styles"
				identifier="edit-site/global-styles"
				title={ __( 'Styles' ) }
				icon={ styles }
				isPinnable={ ! isDistractionFree }
				closeLabel={ __( 'Close Styles' ) }
				className="editor-global-styles-sidebar__panel"
				// The sidebar is a flex column so the panel can fill the
				// remaining height.
				render={ <div className="editor-global-styles-sidebar" /> }
				header={
					<Stack
						className="editor-global-styles-sidebar__header"
						direction="row"
						align="center"
						gap="xs"
					>
						<h2 className="editor-global-styles-sidebar__header-title">
							{ __( 'Styles' ) }
						</h2>
						{ actions }
					</Stack>
				}
			>
				{ content }
			</PluginSidebar>
			<WelcomeGuideStyles />
		</>
	);
}
