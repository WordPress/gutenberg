import type { Field } from '@wordpress/dataviews';
import type { State } from './reducer';

const EMPTY_FIELDS: Field< any >[] = [];

export function isOpen( state: State ): boolean {
	return state.modal.isOpen;
}

export function getId( state: State ): number | null {
	return state.modal.id;
}

export function getDefaultPanel( state: State ): string | null {
	return state.modal.defaultPanel;
}

export function getOnUpdate( state: State ) {
	return state.modal.onUpdate;
}

export function getOnUndo( state: State ) {
	return state.modal.onUndo;
}

export function getOnClose( state: State ) {
	return state.modal.onClose;
}

/**
 * Returns the fields registered on the server for an entity, with the
 * JavaScript parts of their script modules merged in. Empty until the
 * resolver receives them.
 *
 * @param state Data state.
 * @param kind  Entity kind.
 * @param name  Entity name.
 */
export function getEntityFields(
	state: State,
	kind: string,
	name: string
): Field< any >[] {
	return state.fields[ kind ]?.[ name ] ?? EMPTY_FIELDS;
}
