import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { screen } from '@testing-library/react';
import { cleanup, render } from 'vitest-browser-react';
import { createRegistry, RegistryProvider } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { store as noticesStore } from '@wordpress/notices';
import '@wordpress/components/src/style.scss';
// The package stylesheet loads the image editor's built CSS, which only
// exists after a build, so load the same styles from source.
import '@wordpress/image-editor/src/style.scss';
import MediaEditor, {
	type MediaEditorFrameProps,
	type MediaEditorProps,
} from '../index';
import type { Media } from '../../media-editor-provider';
import '../style.scss';

const image: Media = {
	id: 10,
	source_url:
		'data:image/svg+xml,' +
		encodeURIComponent(
			'<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="black"/></svg>'
		),
	mime_type: 'image/svg+xml',
	media_details: { width: 600, height: 400 },
	title: { raw: 'Image', rendered: 'Image' },
};

function Frame( { children }: MediaEditorFrameProps ) {
	return (
		<div
			style={ {
				display: 'flex',
				flexDirection: 'column',
				width: 900,
				height: 650,
			} }
		>
			{ children }
		</div>
	);
}

async function setup( {
	defaultPanel,
}: Pick< MediaEditorProps, 'defaultPanel' > = {} ) {
	await page.viewport( 1000, 800 );
	vi.spyOn( window, 'fetch' ).mockImplementation( async () =>
		Response.json( image )
	);
	const registry = createRegistry();
	registry.register( coreStore );
	registry.register( noticesStore );
	registry.dispatch( coreStore ).addEntities( [
		{
			kind: 'postType',
			name: 'attachment',
			baseURL: '/wp/v2/media',
			baseURLParams: { context: 'edit' },
		},
	] );
	registry
		.dispatch( coreStore )
		.receiveEntityRecords( 'postType', 'attachment', [ image ] );
	await render(
		<RegistryProvider value={ registry }>
			<MediaEditor
				id={ 10 }
				renderFrame={ Frame }
				defaultPanel={ defaultPanel }
			/>
		</RegistryProvider>
	);
}

function getTabNames() {
	return screen.getAllByRole( 'tab' ).map( ( tab ) => tab.textContent );
}

afterEach( async () => {
	await cleanup();
	vi.restoreAllMocks();
} );

describe( 'MediaEditor default panel', () => {
	it( 'opens an image on Details by default', async () => {
		await setup();

		expect(
			await screen.findByRole( 'tab', { name: 'Details' } )
		).toHaveAttribute( 'aria-selected', 'true' );
		expect( getTabNames() ).toEqual( [ 'Details', 'Crop' ] );
	} );

	it( 'opens an image on Crop first when `defaultPanel` is `core/crop`', async () => {
		await setup( { defaultPanel: 'core/crop' } );

		expect(
			await screen.findByRole( 'tab', { name: 'Crop' } )
		).toHaveAttribute( 'aria-selected', 'true' );
		expect( getTabNames() ).toEqual( [ 'Crop', 'Details' ] );
	} );

	it( 'opens on Details and keeps the tab order when no tab matches `defaultPanel`', async () => {
		await setup( { defaultPanel: 'missing' } );

		expect(
			await screen.findByRole( 'tab', { name: 'Details' } )
		).toHaveAttribute( 'aria-selected', 'true' );
		expect( getTabNames() ).toEqual( [ 'Crop', 'Details' ] );
	} );
} );
