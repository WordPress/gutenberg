import { expect, test, vi } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { initializeEditor } from '@wordpress/integration-tests/helpers/integration-test-editor';

test( 'keeps changes to text tracks made during an upload', async () => {
	const mediaUpload = vi.fn();
	await initializeEditor(
		{
			name: 'core/video',
			attributes: {
				src: 'https://example.com/video.mp4',
				tracks: [
					{
						id: 1,
						label: 'English',
						src: 'https://example.com/en.vtt',
						srcLang: 'en',
						kind: 'subtitles',
					},
				],
			},
		},
		true,
		{ mediaUpload }
	);

	await act( async () => screen.getByLabelText( 'Block: Video' ).focus() );
	await userEvent.click(
		await screen.findByRole( 'button', { name: 'Text tracks' } )
	);
	fireEvent.change( screen.getByTestId( 'form-file-upload-input' ), {
		target: {
			files: [ 'fr.vtt', 'es.vtt' ].map(
				( name ) => new File( [ 'WEBVTT' ], name, { type: 'text/vtt' } )
			),
		},
	} );
	const { onFileChange } = mediaUpload.mock.calls[ 0 ][ 0 ];

	await userEvent.click(
		screen.getByRole( 'button', { name: 'Edit English' } )
	);
	await userEvent.click(
		screen.getByRole( 'button', { name: 'Remove track' } )
	);
	const english = () =>
		screen.queryByRole( 'button', { name: 'Edit English' } );
	expect( english() ).not.toBeInTheDocument();

	const french = {
		id: 2,
		title: 'French',
		url: 'https://example.com/fr.vtt',
	};
	act( () => onFileChange( [ french ] ) );
	const editFrench = await screen.findByRole( 'button', {
		name: 'Edit French',
	} );
	expect( english() ).not.toBeInTheDocument();
	await userEvent.click( editFrench );
	await userEvent.click(
		screen.getByRole( 'button', { name: 'Remove track' } )
	);

	// The next upload update includes the track we just removed.
	act( () =>
		onFileChange( [
			french,
			{ id: 3, title: 'Spanish', url: 'https://example.com/es.vtt' },
		] )
	);
	expect(
		await screen.findByRole( 'button', { name: 'Edit Spanish' } )
	).toBeInTheDocument();
	expect(
		screen.queryByRole( 'button', { name: 'Edit French' } )
	).not.toBeInTheDocument();
	expect( english() ).not.toBeInTheDocument();
} );
