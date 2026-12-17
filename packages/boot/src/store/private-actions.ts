import type { DocumentReference } from './types';

/**
 * Opens one of the rail's views in the panel beside it.
 *
 * @param id The view to open, or `null` to close the open one.
 */
export function setOpenView( id: string | null ) {
	return {
		type: 'SET_OPEN_VIEW' as const,
		id,
	};
}

/**
 * Lists a document that has been edited on this visit, ahead of the others.
 * One that is already listed keeps its place.
 *
 * @param document The document.
 */
export function recordEditedDocument( document: DocumentReference ) {
	return {
		type: 'RECORD_EDITED_DOCUMENT' as const,
		document,
	};
}

/**
 * Lists a document that was chosen to be opened first, moving it there if
 * it is listed further down. For a document the list doesn't show, which
 * could not be gone back to otherwise.
 *
 * @param document The document.
 */
export function listDocumentFirst( document: DocumentReference ) {
	return {
		type: 'LIST_DOCUMENT_FIRST' as const,
		document,
	};
}

/**
 * Lists the documents the site edited most recently, after any edited on
 * this visit. Only the first call counts, so the list keeps its order.
 *
 * @param documents The documents, the most recently edited first.
 */
export function seedDocumentHistory( documents: DocumentReference[] ) {
	return {
		type: 'SEED_DOCUMENT_HISTORY' as const,
		documents,
	};
}
