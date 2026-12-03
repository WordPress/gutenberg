import { describe, expect, it, vi } from 'vitest';
import { modal as reducer, fields, DEFAULT_MODAL_STATE } from '../reducer';

describe( 'core/media-editor modal reducer', () => {
	it( 'returns the default state for an unknown action', () => {
		const state = reducer( undefined, { type: '@@INIT' } );
		expect( state ).toEqual( DEFAULT_MODAL_STATE );
	} );

	it( 'opens the modal with id and onUpdate', () => {
		const onUpdate = vi.fn();
		const onClose = vi.fn();
		const state = reducer( undefined, {
			type: 'OPEN_MEDIA_EDITOR_MODAL',
			id: 42,
			onUpdate,
			onUndo: null,
			onClose,
		} );
		expect( state ).toEqual( {
			isOpen: true,
			id: 42,
			defaultPanel: null,
			onUpdate,
			onUndo: null,
			onClose,
		} );
	} );

	it( 'keeps the panel the modal was asked to open on', () => {
		const state = reducer( undefined, {
			type: 'OPEN_MEDIA_EDITOR_MODAL',
			id: 42,
			defaultPanel: 'core/details',
			onUpdate: null,
			onUndo: null,
			onClose: null,
		} );
		expect( state.defaultPanel ).toBe( 'core/details' );
	} );

	it( 'replaces state on a subsequent open (new onUpdate)', () => {
		const firstOnUpdate = vi.fn();
		const firstOnClose = vi.fn();
		const secondOnUpdate = vi.fn();
		const secondOnClose = vi.fn();
		const first = reducer( undefined, {
			type: 'OPEN_MEDIA_EDITOR_MODAL',
			id: 42,
			defaultPanel: 'core/details',
			onUpdate: firstOnUpdate,
			onUndo: null,
			onClose: firstOnClose,
		} );
		const second = reducer( first, {
			type: 'OPEN_MEDIA_EDITOR_MODAL',
			id: 99,
			onUpdate: secondOnUpdate,
			onUndo: null,
			onClose: secondOnClose,
		} );
		expect( second ).toEqual( {
			isOpen: true,
			id: 99,
			defaultPanel: null,
			onUpdate: secondOnUpdate,
			onUndo: null,
			onClose: secondOnClose,
		} );
	} );

	it( 'clears state on close', () => {
		const opened = reducer( undefined, {
			type: 'OPEN_MEDIA_EDITOR_MODAL',
			id: 42,
			onUpdate: vi.fn(),
			onUndo: null,
			onClose: vi.fn(),
		} );
		const closed = reducer( opened, {
			type: 'CLOSE_MEDIA_EDITOR_MODAL',
		} );
		expect( closed ).toEqual( DEFAULT_MODAL_STATE );
	} );
} );

describe( 'core/media-editor fields reducer', () => {
	it( 'stores the fields of an entity by kind and name', () => {
		const attachmentFields = [ { id: 'alt_text' } ];
		const state = fields( undefined, {
			type: 'RECEIVE_ENTITY_FIELDS',
			kind: 'postType',
			name: 'attachment',
			fields: attachmentFields,
		} );
		expect( state ).toEqual( {
			postType: { attachment: attachmentFields },
		} );
	} );

	it( 'is untouched by the modal closing', () => {
		const opened = fields(
			{ postType: { attachment: [ { id: 'alt_text' } ] } },
			{ type: 'CLOSE_MEDIA_EDITOR_MODAL' }
		);
		expect( opened ).toEqual( {
			postType: { attachment: [ { id: 'alt_text' } ] },
		} );
	} );
} );
