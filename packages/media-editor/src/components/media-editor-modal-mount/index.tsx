import { createRoot, StrictMode } from '@wordpress/element';
import { useSelect } from '@wordpress/data';
import { SnackbarNotices } from '@wordpress/notices';
import MediaEditorModal from '../media-editor-modal';
import { store as mediaEditorStore } from '../../store';

/**
 * Renders the media editor modal once it is opened through the
 * `core/media-editor` store. Until then it only subscribes to `isOpen`, so
 * the page pays nothing for the modal while it is closed. The snackbar list
 * shows the notices the modal leaves behind when it closes, such as
 * "Image edited." with its Undo action, on pages without a list of their own.
 *
 * The block editor has a mount of its own, in packages/editor, which passes
 * the aspect-ratio presets from theme.json and relies on the editor's snackbar
 * list. If it moves to this one, both become props here.
 */
function MediaEditorModalMount() {
	const isOpen = useSelect(
		( select ) => select( mediaEditorStore ).isOpen(),
		[]
	);
	return (
		<>
			{ isOpen && <MediaEditorModal /> }
			<SnackbarNotices className="media-editor-modal-mount__snackbar" />
		</>
	);
}

let mountNode: HTMLElement | null = null;

/**
 * Mounts the media editor modal on the current page, so that
 * `openMediaEditorModal` in the `core/media-editor` store has somewhere to
 * render. For pages without a React tree of their own, such as wp-admin
 * screens. Calling it more than once mounts nothing further.
 */
export function initializeMediaEditorModal() {
	if ( mountNode ) {
		return;
	}
	mountNode = document.createElement( 'div' );
	mountNode.className = 'media-editor-modal-mount';
	document.body.appendChild( mountNode );
	createRoot( mountNode ).render(
		<StrictMode>
			<MediaEditorModalMount />
		</StrictMode>
	);
}
