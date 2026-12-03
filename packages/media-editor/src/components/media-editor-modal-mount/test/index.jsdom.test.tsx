// The initializer appends its own root to the document, so the test reads
// the document rather than a rendered container.
/* eslint-disable testing-library/no-node-access */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from '@testing-library/react';
import { initializeMediaEditorModal } from '..';

vi.hoisted( () => globalThis.wpVitest.mockMatchMedia() );

describe( 'initializeMediaEditorModal', () => {
	afterEach( () => {
		document.body.innerHTML = '';
	} );

	it( 'mounts the modal root once, with a snackbar list, however often it is called', async () => {
		await act( async () => {
			initializeMediaEditorModal();
			initializeMediaEditorModal();
		} );

		const mounts = document.querySelectorAll( '.media-editor-modal-mount' );
		expect( mounts ).toHaveLength( 1 );
		expect(
			mounts[ 0 ].querySelector( '.media-editor-modal-mount__snackbar' )
		).not.toBeNull();
		// Closed, so no dialog is rendered.
		expect( document.querySelector( '[role="dialog"]' ) ).toBeNull();
	} );
} );
/* eslint-enable testing-library/no-node-access */
