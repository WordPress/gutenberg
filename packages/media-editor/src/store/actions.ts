import type { Field } from '@wordpress/dataviews';

/**
 * Shape passed to `onUpdate` after a successful save. Deliberately normalized
 * and minimal: `url` instead of REST's `source_url`, so consumers can drop
 * it straight into block attributes (matches the legacy `ImageEditor`'s
 * `onSaveImage` shape at
 * `packages/block-editor/src/components/image-editor/use-save-image.js`).
 * Keeping this decoupled from the REST field names also leaves room to reuse
 * the modal outside a WordPress REST context (e.g. native/Electron hosts).
 */
export interface MediaEditorModalUpdate {
	id: number;
	url?: string;
}

interface OpenMediaEditorModalArgs {
	id: number;
	/**
	 * The sidebar panel the modal opens on, by panel id, e.g. `core/details`
	 * or `core/crop`. Defaults to `core/crop`.
	 */
	defaultPanel?: string;
	onUpdate?: ( updated: MediaEditorModalUpdate ) => void;
	/**
	 * Restore the caller's state after a saved attachment change. May run
	 * before an asynchronous `onUpdate` finishes; the caller should cancel
	 * that update. Without this callback, Undo calls `onUpdate` with the
	 * previous attachment's id and URL.
	 */
	onUndo?: () => void;
	onClose?: () => void;
}

export function openMediaEditorModal( {
	id,
	defaultPanel,
	onUpdate,
	onUndo,
	onClose,
}: OpenMediaEditorModalArgs ) {
	return {
		type: 'OPEN_MEDIA_EDITOR_MODAL' as const,
		id,
		defaultPanel: defaultPanel ?? null,
		onUpdate: onUpdate ?? null,
		onUndo: onUndo ?? null,
		onClose: onClose ?? null,
	};
}

export function closeMediaEditorModal() {
	return { type: 'CLOSE_MEDIA_EDITOR_MODAL' as const };
}

/**
 * Stores the fields of an entity, as the `getEntityFields` resolver receives
 * them from the server.
 *
 * @param kind   Entity kind.
 * @param name   Entity name.
 * @param fields The fields.
 */
export function receiveEntityFields(
	kind: string,
	name: string,
	fields: Field< any >[]
) {
	return {
		type: 'RECEIVE_ENTITY_FIELDS' as const,
		kind,
		name,
		fields,
	};
}
