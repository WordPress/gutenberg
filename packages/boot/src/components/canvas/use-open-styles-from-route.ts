import { useEffect } from '@wordpress/element';
import { useDispatch } from '@wordpress/data';
import { privateApis as routePrivateApis } from '@wordpress/route';
import { store as editorStore } from '@wordpress/editor';
import { store as bootStore } from '../../store';
import { STYLES_SECTION_ID } from '../site-rail/use-sections';
import { unlock } from '../../lock-unlock';

const { useLocation } = unlock( routePrivateApis );

/**
 * Opens the Styles section at the address of Styles, on the screen that the
 * address names, if any. Commands such as "Open additional CSS" go there.
 *
 * @param hasRail Whether the page has a rail, and so Styles as a section.
 */
export default function useOpenStylesFromRoute( hasRail: boolean ) {
	const location = useLocation();
	const { setOpenView } = unlock( useDispatch( bootStore ) );
	const { setStylesPath } = unlock( useDispatch( editorStore ) );

	useEffect( () => {
		if ( ! hasRail || location.pathname !== '/styles' ) {
			return;
		}
		const { section } = location.search as { section?: string };
		setStylesPath( section ?? '/' );
		setOpenView( STYLES_SECTION_ID );
	}, [ hasRail, location, setOpenView, setStylesPath ] );
}
