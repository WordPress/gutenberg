import { useDispatch } from '@wordpress/data';
import { useEffect } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import {
	privateApis as editorPrivateApis,
	store as editorStore,
} from '@wordpress/editor';
import { unlock } from '../../lock-unlock';

const { SitePanelHeader, useGlobalStylesPanel, WelcomeGuideStyles } =
	unlock( editorPrivateApis );

/**
 * The site's styles, in place of the Styles sidebar. Its navigation starts
 * again each time it opens, and it closes the style book and revisions it
 * opened as it closes.
 */
export default function StylesView() {
	const { actions, content } = useGlobalStylesPanel( { isActive: true } );
	const { resetStylesNavigation } = unlock( useDispatch( editorStore ) );
	useEffect( () => () => resetStylesNavigation(), [ resetStylesNavigation ] );

	return (
		<div className="edit-site-site-panel-styles">
			<SitePanelHeader title={ __( 'Styles' ) }>
				{ actions }
			</SitePanelHeader>
			<div className="edit-site-site-panel-styles__content">
				{ content }
			</div>
			<WelcomeGuideStyles />
		</div>
	);
}
