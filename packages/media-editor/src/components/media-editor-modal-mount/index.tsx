import { createRoot, StrictMode } from '@wordpress/element';
import { useSelect } from '@wordpress/data';
import { SnackbarNotices } from '@wordpress/notices';
import type { AspectRatioPreset } from '../../state/aspect-ratio-presets';
import MediaEditorModal from '../media-editor-modal';
import { store as mediaEditorStore } from '../../store';

interface MediaEditorModalMountProps {
	/**
	 * Fixed aspect-ratio presets for image cropping. Free and Original are
	 * always provided by the media editor.
	 */
	aspectRatioPresets?: AspectRatioPreset[];
	/**
	 * Whether to render a snackbar list for the notices the modal leaves
	 * behind when it closes, such as "Image edited." with its Undo action.
	 * Hosts with a snackbar list of their own, like the block editor, leave
	 * this off.
	 */
	withNotices?: boolean;
}

/**
 * Renders the media editor modal once it is opened through the
 * `core/media-editor` store. Until then it only subscribes to `isOpen`, so
 * a page mounting it pays nothing for the modal while it is closed.
 */
export function MediaEditorModalMount( {
	aspectRatioPresets,
	withNotices = false,
}: MediaEditorModalMountProps ) {
	const isOpen = useSelect(
		( select ) => select( mediaEditorStore ).isOpen(),
		[]
	);
	return (
		<>
			{ isOpen && (
				<MediaEditorModal aspectRatioPresets={ aspectRatioPresets } />
			) }
			{ withNotices && (
				<SnackbarNotices className="media-editor-modal-mount__snackbar" />
			) }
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
			<MediaEditorModalMount withNotices />
		</StrictMode>
	);
}
