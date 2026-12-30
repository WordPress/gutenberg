import { createRoot } from '@wordpress/element';
import { EditScreenVersions } from './components/edit-screen-versions';
import { ListVersions } from './components/list-versions';
import { initializeGrid } from './grid';
import type { ImageVersion } from './types';

/**
 * Reloads the list view, which is rendered on the server, with its own
 * "Media file updated." notice.
 */
function reloadList() {
	const url = new URL( window.location.href );
	url.searchParams.set( 'posted', '1' );
	window.location.assign( url );
}

function initializeMounts() {
	document
		.querySelectorAll< HTMLElement >( '.media-library-versions-mount' )
		.forEach( ( element ) => {
			const imageId = Number( element.dataset.imageId );
			const versions: ImageVersion[] = JSON.parse(
				element.dataset.versions ?? '[]'
			);
			const row = element.closest( 'tr' );

			if ( element.dataset.context === 'edit' ) {
				createRoot( element ).render(
					<EditScreenVersions
						versions={ versions }
						imageId={ imageId }
					/>
				);
			} else if ( row ) {
				createRoot( element ).render(
					<ListVersions
						versions={ versions }
						imageId={ imageId }
						row={ row }
						onCurrentChange={ reloadList }
					/>
				);
			}
		} );
}

const media = ( window as any ).wp?.media;

// The grid is built when the document is ready, so its classes have to be
// extended before that.
if ( media?.view?.MediaFrame?.EditAttachments ) {
	initializeGrid( media );
}

if ( document.readyState === 'loading' ) {
	document.addEventListener( 'DOMContentLoaded', initializeMounts );
} else {
	initializeMounts();
}
