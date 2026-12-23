import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { screen, waitFor } from '@testing-library/react';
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
	type MediaEditorSaveMode,
} from '../index';
import type { Media } from '../../media-editor-provider';
import '../../media-preview/style.scss';
import '../style.scss';
import '../../media-form/style.scss';
import '../../media-editor-modal/style.scss';
import '../../media-editor-canvas/style.scss';
import '../../media-editor-image-controls/style.scss';
import '../../media-editor-keyboard-shortcuts-modal/style.scss';
import '../../rotation-ruler/style.scss';

const ID = 11;
const svg = ( fill: string ) =>
	'data:image/svg+xml,' +
	encodeURIComponent(
		`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="${ fill }"/></svg>`
	);
const attachment: Media = {
	id: ID,
	source_url: svg( 'black' ),
	mime_type: 'image/svg+xml',
	media_details: { width: 600, height: 400 },
	alt_text: 'Alternative text',
	title: { raw: 'Title', rendered: 'Title' },
	post: 5,
};
const restoreLink = {
	'wp:action-restore-original': [ { href: `/wp/v2/media/${ ID }/edit` } ],
};
// What the server responds with after a restore: the original file, and no
// restore link.
const restored: Media = { ...attachment, source_url: svg( 'white' ) };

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
			<MediaEditor.HeaderActions />
			{ children }
			<MediaEditor.HistoryActions />
			<MediaEditor.SaveActions />
		</div>
	);
}

async function setup( {
	saveMode,
	restorable = false,
	failRestore = false,
}: {
	saveMode?: MediaEditorSaveMode;
	restorable?: boolean;
	failRestore?: boolean;
} = {} ) {
	await page.viewport( 1000, 800 );
	// The attachment as the server holds it; reads after a write return it.
	let current: Media = restorable
		? { ...attachment, _links: restoreLink }
		: attachment;
	const writes = vi.fn();
	vi.spyOn( window, 'fetch' ).mockImplementation(
		async ( input, options ) => {
			const url = new URL( String( input ), window.location.href );
			// `apiFetch` sends PATCH and DELETE as a POST with this header.
			const method =
				new Headers( options?.headers ).get(
					'X-HTTP-Method-Override'
				) ??
				options?.method ??
				'GET';
			if ( method !== 'GET' ) {
				writes(
					method,
					url.pathname,
					options?.body
						? JSON.parse( String( options.body ) )
						: undefined
				);
				if ( method === 'DELETE' ) {
					if ( failRestore ) {
						return Response.json(
							{
								code: 'rest_cannot_restore_image',
								message: 'The server said no.',
							},
							{ status: 500 }
						);
					}
					current = restored;
				}
			}
			return Response.json( current );
		}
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
			rawAttributes: [ 'title', 'caption', 'description' ],
		},
	] );
	registry
		.dispatch( coreStore )
		.receiveEntityRecords( 'postType', 'attachment', [ current ] );
	const onSaved = vi.fn();
	await render(
		<RegistryProvider value={ registry }>
			<MediaEditor
				id={ ID }
				onSaved={ onSaved }
				saveMode={ saveMode }
				renderFrame={ Frame }
				fields={ [
					{
						id: 'alt_text',
						label: 'Alternative text',
						type: 'text',
					},
				] }
			/>
		</RegistryProvider>
	);
	return { registry, writes, onSaved };
}

async function flipAndSave() {
	await userEvent.click( screen.getByRole( 'tab', { name: 'Crop' } ) );
	await userEvent.click(
		screen.getByRole( 'button', { name: 'Flip horizontal' } )
	);
	await userEvent.click( screen.getByRole( 'button', { name: 'Save' } ) );
}

async function typeUnsavedAltText() {
	await userEvent.click( screen.getByRole( 'tab', { name: 'Details' } ) );
	await userEvent.fill(
		screen.getByRole( 'textbox', { name: 'Alternative text' } ),
		'Unsaved text'
	);
}

async function restoreOriginal() {
	await userEvent.click( screen.getByRole( 'button', { name: 'History' } ) );
	await userEvent.click(
		screen.getByRole( 'menuitem', { name: /^Restore original/ } )
	);
}

afterEach( async () => {
	await cleanup();
	vi.restoreAllMocks();
} );

describe( 'Edit in place', () => {
	it( 'saves a transform to the same attachment with a PATCH in replace mode', async () => {
		const { writes, onSaved } = await setup( { saveMode: 'replace' } );

		await flipAndSave();

		await waitFor( () => expect( onSaved ).toHaveBeenCalledTimes( 1 ) );
		expect( writes ).toHaveBeenCalledExactlyOnceWith(
			'PATCH',
			`/wp/v2/media/${ ID }/edit`,
			expect.objectContaining( { src: attachment.source_url } )
		);
		expect( onSaved ).toHaveBeenCalledWith(
			expect.objectContaining( { id: ID } )
		);
	} );

	it( 'saves a transform as a copy with a POST by default', async () => {
		const { writes, onSaved } = await setup();

		await flipAndSave();

		await waitFor( () => expect( onSaved ).toHaveBeenCalledTimes( 1 ) );
		expect( writes ).toHaveBeenCalledExactlyOnceWith(
			'POST',
			`/wp/v2/media/${ ID }/edit`,
			expect.objectContaining( { src: attachment.source_url } )
		);
	} );

	it( 'does not offer a restore without the restore link', async () => {
		await setup( { saveMode: 'replace' } );

		expect(
			screen.getByRole( 'button', { name: 'History' } )
		).toHaveAttribute( 'aria-disabled', 'true' );
	} );

	it( 'ignores the restore link in copy mode', async () => {
		await setup( { restorable: true } );

		expect(
			screen.getByRole( 'button', { name: 'History' } )
		).toHaveAttribute( 'aria-disabled', 'true' );
	} );

	it( 'restores the original at once and discards unsaved details', async () => {
		const { registry, writes, onSaved } = await setup( {
			saveMode: 'replace',
			restorable: true,
		} );
		await typeUnsavedAltText();

		await restoreOriginal();

		await waitFor( () =>
			expect(
				registry
					.select( coreStore )
					.getEntityRecord( 'postType', 'attachment', ID )?.source_url
			).toBe( restored.source_url )
		);
		expect( writes ).toHaveBeenCalledExactlyOnceWith(
			'DELETE',
			`/wp/v2/media/${ ID }/edit`,
			undefined
		);
		expect(
			registry
				.select( coreStore )
				.hasEditsForEntityRecord( 'postType', 'attachment', ID )
		).toBe( false );
		expect( onSaved ).not.toHaveBeenCalled();
	} );

	it( 'keeps unsaved details and reports the error when a restore fails', async () => {
		const { registry } = await setup( {
			saveMode: 'replace',
			restorable: true,
			failRestore: true,
		} );
		await typeUnsavedAltText();

		await restoreOriginal();

		await waitFor( () =>
			expect(
				registry.select( noticesStore ).getNotices( 'media-editor' )
			).toEqual( [
				expect.objectContaining( {
					status: 'error',
					content:
						'Could not restore the original image. The server said no.',
				} ),
			] )
		);
		expect(
			screen.getByRole( 'textbox', { name: 'Alternative text' } )
		).toHaveValue( 'Unsaved text' );
		expect(
			registry
				.select( coreStore )
				.getEntityRecord( 'postType', 'attachment', ID )?.source_url
		).toBe( attachment.source_url );
	} );
} );
