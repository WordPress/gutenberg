import { beforeEach, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import { createRegistry, RegistryProvider } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { store as coreStore } from '@wordpress/core-data';
import { store as editorStore } from '../../../store';
import ResizableEditor from '../';

let registry: ReturnType< typeof createRegistry >;

beforeEach( () => {
	registry = createRegistry();
	registry.register( coreStore );
	registry.register( blockEditorStore );
	registry.register( editorStore );
} );

async function getEditorWidth( enableResizing: boolean ) {
	await render(
		<RegistryProvider value={ registry }>
			<div style={ { width: 236, height: 400 } }>
				<ResizableEditor enableResizing={ enableResizing }>
					<div style={ { height: '100%' } }>Canvas</div>
				</ResizableEditor>
			</div>
		</RegistryProvider>
	);
	return page.getByText( 'Canvas' ).element().getBoundingClientRect().width;
}

it( 'fits a container that is narrower than the minimum resizing width', async () => {
	expect( await getEditorWidth( false ) ).toBe( 236 );
} );

it( 'keeps the minimum width while it can be resized', async () => {
	expect( await getEditorWidth( true ) ).toBe( 300 );
} );
