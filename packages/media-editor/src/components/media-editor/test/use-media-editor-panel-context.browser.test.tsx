import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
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
	useMediaEditorPanelContext,
	type MediaEditorFrameProps,
} from '../index';
import { useMediaEditor } from '../../../state';
import type { Media } from '../../media-editor-provider';
import '../style.scss';

const image: Media = {
	id: 31,
	source_url:
		'data:image/svg+xml,' +
		encodeURIComponent(
			'<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="black"/></svg>'
		),
	mime_type: 'image/svg+xml',
	media_details: { width: 600, height: 400 },
	title: { raw: 'Black', rendered: 'Black' },
};

// A `rotate` the probe kept, as a panel keeps a callback for later.
const kept: { rotate?: ( direction: 1 | -1 ) => void } = {};

/* A panel's view of the editor, beside what the session itself holds. */
function Probe() {
	const {
		mediaType,
		isSaving,
		aspectRatioValue,
		setAspectRatioValue,
		rotate,
		flipHorizontal,
		flipVertical,
	} = useMediaEditorPanelContext();
	const { state } = useMediaEditor().imageEditor;
	return (
		<div>
			<p>
				{ `type:${ mediaType } saving:${ isSaving } ratio:${ aspectRatioValue } rotation:${ Math.abs(
					state.rotation
				) } flipped:${ state.flip.horizontal },${ state.flip.vertical }` }
			</p>
			<button onClick={ () => setAspectRatioValue( '1' ) }>Square</button>
			<button onClick={ () => rotate( 1 ) }>Rotate</button>
			<button
				onClick={ () => {
					kept.rotate = rotate;
				} }
			>
				Keep rotate
			</button>
			<button
				onClick={ () => {
					flipHorizontal();
					flipVertical();
				} }
			>
				Flip both
			</button>
		</div>
	);
}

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
			<Probe />
			<MediaEditor.SaveActions />
			{ children }
		</div>
	);
}

async function setup( {
	onEdit,
}: { onEdit?: () => Promise< Response > } = {} ) {
	await page.viewport( 1000, 800 );
	vi.spyOn( window, 'fetch' ).mockImplementation( async ( input ) =>
		onEdit && String( input ).includes( '/edit' )
			? onEdit()
			: Response.json( image )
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
		.receiveEntityRecords( 'postType', 'attachment', [ image ] );
	await render(
		<RegistryProvider value={ registry }>
			<MediaEditor id={ 31 } renderFrame={ Frame } />
		</RegistryProvider>
	);
}

afterEach( async () => {
	await cleanup();
	vi.restoreAllMocks();
} );

describe( 'useMediaEditorPanelContext', () => {
	it( 'reads the editor and drives the session', async () => {
		await setup();

		expect(
			await screen.findByText( /^type:image saving:false ratio:/ )
		).toBeInTheDocument();

		await userEvent.click(
			screen.getByRole( 'button', { name: 'Square' } )
		);
		expect( await screen.findByText( /ratio:1 / ) ).toBeInTheDocument();

		await userEvent.click(
			screen.getByRole( 'button', { name: 'Rotate' } )
		);
		expect( await screen.findByText( /rotation:90 / ) ).toBeInTheDocument();

		await userEvent.click(
			screen.getByRole( 'button', { name: 'Flip both' } )
		);
		expect(
			await screen.findByText( /flipped:true,true$/ )
		).toBeInTheDocument();
	} );

	it( 'ignores changes while a save runs, from callbacks kept before it began', async () => {
		let finishSave: ( response: Response ) => void = () => {};
		await setup( {
			onEdit: () =>
				new Promise( ( resolve ) => {
					finishSave = resolve;
				} ),
		} );
		await userEvent.click(
			await screen.findByRole( 'button', { name: 'Rotate' } )
		);
		expect( await screen.findByText( /rotation:90 / ) ).toBeInTheDocument();
		await userEvent.click(
			screen.getByRole( 'button', { name: 'Keep rotate' } )
		);

		await userEvent.click( screen.getByRole( 'button', { name: 'Save' } ) );
		expect( await screen.findByText( /saving:true/ ) ).toBeInTheDocument();
		kept.rotate?.( 1 );
		await new Promise( ( resolve ) => requestAnimationFrame( resolve ) );

		expect( screen.getByText( /rotation:90 / ) ).toBeInTheDocument();
		finishSave( Response.json( image ) );
	} );
} );
