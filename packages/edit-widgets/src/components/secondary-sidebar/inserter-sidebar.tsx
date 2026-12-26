import { __experimentalLibrary as Library } from '@wordpress/block-editor';
import { useViewportMatch } from '@wordpress/compose';
import { useCallback, useRef } from '@wordpress/element';
import type { RefObject } from '@wordpress/element';
import { useSelect, useDispatch } from '@wordpress/data';
import { ESCAPE } from '@wordpress/keycodes';
import type { KeyboardEvent } from 'react';
import useWidgetLibraryInsertionPoint from '../../hooks/use-widget-library-insertion-point';
import { store as editWidgetsStore } from '../../store';
import { unlock } from '../../lock-unlock';

export default function InserterSidebar() {
	const isMobileViewport = useViewportMatch( 'medium', '<' );
	const { rootClientId, insertionIndex } = useWidgetLibraryInsertionPoint();

	const inserterSidebarToggleRef = useSelect( ( select ) => {
		return unlock(
			select( editWidgetsStore )
		).getInserterSidebarToggleRef();
	}, [] );

	const { setIsInserterOpened } = useDispatch( editWidgetsStore );

	const closeInserter = useCallback( () => {
		setIsInserterOpened( false );
		inserterSidebarToggleRef.current?.focus();
	}, [ setIsInserterOpened, inserterSidebarToggleRef ] );

	const closeOnEscape = useCallback(
		( event: KeyboardEvent ) => {
			if ( event.keyCode === ESCAPE && ! event.defaultPrevented ) {
				event.preventDefault();
				closeInserter();
			}
		},
		[ closeInserter ]
	);

	const libraryRef = useRef< HTMLDivElement >( undefined );

	return (
		// eslint-disable-next-line jsx-a11y/no-static-element-interactions
		<div
			className="edit-widgets-layout__inserter-panel"
			onKeyDown={ closeOnEscape }
		>
			<div className="edit-widgets-layout__inserter-panel-content">
				<Library
					showInserterHelpPanel
					shouldFocusBlock={ isMobileViewport }
					rootClientId={ rootClientId }
					__experimentalInsertionIndex={ insertionIndex }
					ref={ libraryRef as RefObject< HTMLDivElement > }
					onClose={ closeInserter }
				/>
			</div>
		</div>
	);
}
