import { useSelect, useDispatch } from '@wordpress/data';
import { useEffect, useRef } from '@wordpress/element';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { store as coreStore } from '@wordpress/core-data';
import { privateApis as routerPrivateApis } from '@wordpress/router';
import { addQueryArgs } from '@wordpress/url';
import { unlock } from '../../lock-unlock';
import { getSectionKey } from './get-section-key';

const { useHistory, useLocation } = unlock( routerPrivateApis );

/**
 * The query argument that names the global element being edited in place.
 */
const QUERY_ARG = 'isolated';

/**
 * Gives a global element edited in place a URL of its own, so it can be
 * linked to and reloaded, and so the browser's Back leaves it as the Back
 * button used to when it opened in a second editor.
 *
 * The two directions are kept apart by remembering which state the URL and
 * the editor last agreed on: a change on one side is copied to the other,
 * and the copy is then recognised for what it is rather than copied back.
 *
 * @param enabled Whether the editor is in edit mode.
 */
export default function useIsolatedSectionURLSync( enabled: boolean ) {
	const location = useLocation();
	const history = useHistory();
	const urlKey: string | undefined =
		( location.query as Record< string, string | undefined > )[
			QUERY_ARG
		] || undefined;

	const { stateKey, urlClientId } = useSelect(
		( select ) => {
			const { getBlocksByName, getBlockName, getBlockAttributes } =
				select( blockEditorStore );
			const { getIsolatedSection } = unlock( select( blockEditorStore ) );
			const stylesheet = (
				select( coreStore ).getCurrentTheme() as
					{ stylesheet?: string } | undefined
			 )?.stylesheet;
			const keyOf = ( clientId: string ) =>
				getSectionKey(
					getBlockName( clientId ),
					getBlockAttributes( clientId ),
					stylesheet
				);
			const isolated: string | undefined = getIsolatedSection();
			return {
				stateKey: isolated ? keyOf( isolated ) : undefined,
				// Found once the block is in the canvas, which on a fresh load
				// is a while after the URL is.
				urlClientId: urlKey
					? [
							...getBlocksByName( 'core/template-part' ),
							...getBlocksByName( 'core/block' ),
						].find(
							( clientId: string ) => keyOf( clientId ) === urlKey
						)
					: undefined,
			};
		},
		[ urlKey ]
	);

	const { editContentOnlySection, stopEditingContentOnlySection } = unlock(
		useDispatch( blockEditorStore )
	);

	// What the URL and the editor last agreed on.
	const agreedRef = useRef< string | undefined >( undefined );
	// Whether the URL entry for the current element was pushed from here, so
	// leaving can step back through it rather than add another.
	const pushedRef = useRef( false );
	// Set while a step back is on its way, before the URL has caught up.
	const steppingBackRef = useRef( false );

	useEffect( () => {
		if ( ! enabled ) {
			return;
		}

		if ( steppingBackRef.current ) {
			if ( urlKey ) {
				return;
			}
			steppingBackRef.current = false;
		}

		if ( stateKey === urlKey ) {
			agreedRef.current = stateKey;
			return;
		}

		// The editor changed: copy it to the URL.
		if ( stateKey !== agreedRef.current ) {
			agreedRef.current = stateKey;
			if ( stateKey ) {
				pushedRef.current = true;
				history.navigate(
					addQueryArgs( location.path, { [ QUERY_ARG ]: stateKey } )
				);
			} else if ( pushedRef.current ) {
				pushedRef.current = false;
				steppingBackRef.current = true;
				history.back();
			} else {
				history.navigate(
					addQueryArgs( location.path, { [ QUERY_ARG ]: undefined } ),
					{ replace: true }
				);
			}
			return;
		}

		// The URL changed — a link, a reload, the browser's Back or Forward:
		// copy it to the editor.
		if ( urlKey ) {
			if ( urlClientId ) {
				agreedRef.current = urlKey;
				editContentOnlySection( urlClientId );
			}
		} else {
			agreedRef.current = undefined;
			pushedRef.current = false;
			stopEditingContentOnlySection();
		}
	}, [
		enabled,
		stateKey,
		urlKey,
		urlClientId,
		location.path,
		history,
		editContentOnlySection,
		stopEditingContentOnlySection,
	] );
}
