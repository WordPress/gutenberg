import { Modal } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { ShortcutProvider } from '@wordpress/keyboard-shortcuts';
import { store as noticesStore } from '@wordpress/notices';
import type { Field, Form } from '@wordpress/dataviews';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { AspectRatioPreset } from '../../state/aspect-ratio-presets';
import MediaEditor from '../media-editor';
import type { Media } from '../media-editor-provider';
import { store as mediaEditorStore } from '../../store';
import type { MediaEditorModalUpdate } from '../../store/actions';
import {
	useAttachmentFields,
	useAttachmentForm,
} from './use-attachment-details';

interface MediaEditorModalProps {
	/**
	 * Attachment fields to render in the Details tab. When omitted, the
	 * fields registered on the server for attachments are loaded here.
	 * Hosts with a fields loader of their own, such as the block editor,
	 * pass theirs.
	 */
	fields?: Field< Media >[];
	/**
	 * Form the fields are laid out with in the Details tab. When omitted,
	 * the form of the attachment view configuration is loaded here, and
	 * until it resolves a default layout of the core attachment fields is
	 * used.
	 */
	form?: Form;
	/**
	 * Fixed aspect-ratio presets for image cropping. Free and Original are
	 * always provided by the media editor.
	 */
	aspectRatioPresets?: AspectRatioPreset[];
}

// Rotate, flip and aspect ratio are only in the Crop panel for now. This can
// go once they move under the canvas (#87282).
const DEFAULT_PANEL = 'core/crop';

/**
 * The modal's footer chrome. The fine-rotation ruler and the image controls
 * both live under the canvas (in `media-editor__content`), never here, so the
 * footer has one layout at every width: History on the left, Cancel/Save on
 * the right.
 */
function ModalFooter() {
	return (
		<div
			className="media-editor-modal__footer"
			role="region"
			aria-label={ __( 'Editor actions' ) }
		>
			<MediaEditor.HistoryActions />
			<MediaEditor.SaveActions />
		</div>
	);
}

/**
 * The media editor in a modal, opened through the `core/media-editor` store.
 * Renders nothing while closed, so the fields and form are only requested
 * once it opens.
 */
export function MediaEditorModal( props: MediaEditorModalProps ) {
	const isModalOpen = useSelect(
		( select ) => select( mediaEditorStore ).isOpen(),
		[]
	);
	if ( ! isModalOpen ) {
		return null;
	}
	return <MediaEditorModalContent { ...props } />;
}

function MediaEditorModalContent( {
	fields,
	form,
	aspectRatioPresets,
}: MediaEditorModalProps ) {
	const { id, defaultPanel, onUpdate, onUndo, onClose } = useSelect(
		( select ) => {
			const {
				getId,
				getDefaultPanel,
				getOnUpdate,
				getOnUndo,
				getOnClose,
			} = select( mediaEditorStore );
			return {
				id: getId(),
				defaultPanel: getDefaultPanel(),
				onUpdate: getOnUpdate(),
				onUndo: getOnUndo(),
				onClose: getOnClose(),
			};
		},
		[]
	);
	const loadedFields = useAttachmentFields( fields === undefined );
	const loadedForm = useAttachmentForm( form === undefined );

	const { closeMediaEditorModal } = useDispatch( mediaEditorStore );
	const { createSuccessNotice } = useDispatch( noticesStore );

	if ( ! id ) {
		return null;
	}

	const portalElement =
		typeof document === 'undefined' ? null : document.body;

	// React synthetic events bubble through the React tree, not the DOM tree,
	// so a host `ShortcutProvider` higher up still receives keydown events
	// from inside this portaled modal. Stop propagation at the modal boundary
	// so host shortcuts (undo/redo, save, etc.) don't fire from within.
	const stopKeyDownPropagation = (
		event: ReactKeyboardEvent< HTMLDivElement >
	) => {
		event.stopPropagation();
	};

	const handleClose = () => {
		closeMediaEditorModal();
		onClose?.();
	};

	return (
		<MediaEditor
			id={ id }
			fields={ fields ?? loadedFields }
			form={ form ?? loadedForm }
			aspectRatioPresets={ aspectRatioPresets }
			shouldCloseOnEsc
			noticesClassName="media-editor-modal__snackbar"
			noticesPortalElement={ portalElement }
			defaultPanel={ defaultPanel ?? DEFAULT_PANEL }
			onClose={ handleClose }
			onSaved={ ( { id: savedId, url, previous } ) => {
				if ( savedId && onUpdate ) {
					const update: MediaEditorModalUpdate = {
						id: savedId,
						url,
					};
					onUpdate( update );
				}
				handleClose();
				if ( previous && savedId !== previous.id && onUpdate ) {
					// Intentionally unscoped: the modal is closing, so the
					// snackbar surfaces in the host editor (not the media
					// editor's `MEDIA_EDITOR_NOTICES_CONTEXT` region).
					createSuccessNotice( __( 'Image edited.' ), {
						type: 'snackbar',
						actions: [
							{
								label: __( 'Undo' ),
								onClick: () => {
									if ( onUndo ) {
										onUndo();
										return;
									}
									onUpdate( {
										id: previous.id,
										url: previous.url,
									} );
								},
							},
						],
					} );
				}
			} }
			renderFrame={ ( {
				children,
				onRequestClose,
				onKeyDown,
				shouldCloseOnClickOutside,
			} ) => (
				<ShortcutProvider
					className="media-editor-modal__shortcut-scope"
					onKeyDown={ stopKeyDownPropagation }
				>
					<Modal
						className="media-editor-modal"
						title={ __( 'Edit media' ) }
						size="fill"
						isDismissible={ false }
						shouldCloseOnClickOutside={ shouldCloseOnClickOutside }
						onKeyDown={ onKeyDown }
						onRequestClose={ onRequestClose }
						headerActions={
							<MediaEditor.HeaderActions showCloseButton />
						}
					>
						{ children }
						<ModalFooter />
					</Modal>
				</ShortcutProvider>
			) }
		/>
	);
}

export default MediaEditorModal;
