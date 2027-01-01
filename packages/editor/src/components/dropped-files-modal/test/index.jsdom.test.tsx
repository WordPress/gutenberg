import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
	createBlock,
	registerBlockType,
	unregisterBlockType,
} from '@wordpress/blocks';
import type { BlockConfiguration } from '@wordpress/blocks';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { dispatch, select } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import DroppedFilesModal, { useDroppedFiles } from '..';
import { store as editorStore } from '../../../store';

const image = new File( [ 'a' ], 'a.png', { type: 'image/png' } );
const program = new File( [ 'a' ], 'a.exe', {
	type: 'application/x-msdownload',
} );
const mediaUpload = vi.fn();
const transform = vi.fn( () => createBlock( 'test/image' ) );

function Test( {
	dropped,
	canInsertBlocks = true,
}: {
	dropped: File[];
	canInsertBlocks?: boolean;
} ) {
	const { files, onFilesDrop, clearFiles } = useDroppedFiles();
	return (
		<>
			<button onClick={ () => onFilesDrop( dropped ) }>Drop</button>
			{ files.length > 0 && (
				<DroppedFilesModal
					files={ files }
					canInsertBlocks={ canInsertBlocks }
					onClose={ clearFiles }
				/>
			) }
		</>
	);
}

async function renderAndDrop( dropped: File[], canInsertBlocks?: boolean ) {
	render( <Test dropped={ dropped } canInsertBlocks={ canInsertBlocks } /> );
	await userEvent.click( screen.getByRole( 'button', { name: 'Drop' } ) );
}

const getErrors = () =>
	select( noticesStore )
		.getNotices()
		.map( ( { content } ) => content );
const option = ( name: string ) => screen.queryByRole( 'button', { name } );

describe( 'DroppedFilesModal', () => {
	beforeAll( () => {
		registerBlockType( 'test/image', {
			apiVersion: 3,
			title: 'Image',
			category: 'media',
			attributes: {},
			save: () => null,
			transforms: {
				from: [
					{
						type: 'files',
						isMatch: ( files: File[] ) =>
							files.every( ( { type } ) =>
								type.startsWith( 'image/' )
							),
						transform,
					},
				],
			},
		} as unknown as BlockConfiguration );
	} );

	afterAll( () => {
		unregisterBlockType( 'test/image' );
	} );

	beforeEach( async () => {
		mediaUpload.mockClear();
		transform.mockClear();
		await dispatch( noticesStore ).removeAllNotices( 'snackbar' );
		await dispatch( blockEditorStore ).resetBlocks( [] );
		await dispatch( blockEditorStore ).updateSettings( {
			mediaUpload,
			templateLock: false,
		} );
		await dispatch( editorStore ).updateEditorSettings( {
			// The type comes from the default settings, where it's empty.
			allowedMimeTypes: { png: 'image/png' } as unknown as null,
		} );
	} );

	it( 'shows an error to users who cannot upload files', async () => {
		await dispatch( blockEditorStore ).updateSettings( {
			mediaUpload: undefined,
		} );
		await renderAndDrop( [ image ] );

		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
		expect( getErrors() ).toEqual( [
			"Your account doesn't have permission to upload files.",
		] );
	} );

	it( 'only keeps the files that can be uploaded', async () => {
		await renderAndDrop( [ image, program ] );

		expect(
			screen.getByRole( 'dialog', {
				name: 'Where do you want to insert the image?',
			} )
		).toBeVisible();
		expect( getErrors() ).toEqual( [ expect.stringContaining( 'a.exe' ) ] );

		await userEvent.click( option( 'Media Library' )! );

		expect( mediaUpload ).toHaveBeenCalledWith(
			expect.objectContaining( { filesList: [ image ] } )
		);
		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
	} );

	it( 'inserts blocks, and lets them update their attributes', async () => {
		await renderAndDrop( [ image ] );

		await userEvent.click( option( 'End of the content' )! );

		expect( transform ).toHaveBeenCalledWith(
			[ image ],
			expect.any( Function )
		);
		expect( select( blockEditorStore ).getBlocks() ).toHaveLength( 1 );
	} );

	it( 'does nothing when closed', async () => {
		await renderAndDrop( [ image ] );

		await userEvent.keyboard( '{Escape}' );

		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
		expect( mediaUpload ).not.toHaveBeenCalled();
		expect( select( blockEditorStore ).getBlocks() ).toHaveLength( 0 );
	} );

	it( 'does not offer to insert blocks if the editor does not show them', async () => {
		await renderAndDrop( [ image ], false );

		expect( option( 'Media Library' ) ).toBeVisible();
		expect( option( 'End of the content' ) ).not.toBeInTheDocument();
	} );

	it( 'does not offer to insert blocks if they are locked', async () => {
		await dispatch( blockEditorStore ).updateSettings( {
			templateLock: 'all',
		} );
		await renderAndDrop( [ image ] );

		expect( option( 'Media Library' ) ).toBeVisible();
		expect( option( 'End of the content' ) ).not.toBeInTheDocument();
	} );

	it( 'does not offer a featured image if the post type has none', async () => {
		await renderAndDrop( [ image ] );

		expect( option( 'Featured image' ) ).not.toBeInTheDocument();
	} );
} );
