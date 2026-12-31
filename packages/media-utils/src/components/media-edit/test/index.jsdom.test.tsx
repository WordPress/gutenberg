import {
	render,
	screen,
	waitForElementToBeRemoved,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	createReduxStore,
	createRegistry,
	RegistryProvider,
} from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { addFilter, removeFilter } from '@wordpress/hooks';
import { store as noticesStore } from '@wordpress/notices';
import LegacyMediaUpload from '../../media-upload';
import MediaEdit, { MediaEditControl } from '../index';

globalThis.wpVitest.mockMatchMedia();
globalThis.wpVitest.mockResizeObserver();

const field = {
	id: 'featured_media',
	type: 'media',
	label: 'Featured Image',
	placeholder: 'Set featured image',
	getValue: ( { item }: { item: { featured_media?: number } } ) =>
		item.featured_media,
	setValue: ( { value }: { value?: number } ) => ( {
		featured_media: value ?? 0,
	} ),
} as any;

// The component reads the upload permission and the attachments from the
// `core` store; a stand-in avoids the resolvers' requests.
function createTestRegistry( {
	canUpload = true,
	attachments = null,
}: { canUpload?: boolean; attachments?: unknown[] | null } = {} ) {
	const registry = createRegistry();
	registry.register(
		createReduxStore( 'core', {
			reducer: ( state = {} ) => state,
			selectors: {
				canUser: () => canUpload,
				getEntityRecords: () => attachments,
			},
			actions: {
				receiveEntityRecords: () => ( {
					type: 'RECEIVE_ENTITY_RECORDS',
				} ),
			},
		} )
	);
	registry.register( noticesStore );
	return registry;
}

describe( 'MediaEdit', () => {
	afterEach( () => {
		vi.restoreAllMocks();
		removeFilter( 'editor.MediaUpload', 'test/media-upload-marker' );
	} );

	it( 'resolves the media picker through the editor.MediaUpload filter only in the filtered variant', async () => {
		const received: Record< string, unknown >[] = [];
		addFilter(
			'editor.MediaUpload',
			'test/media-upload-marker',
			( MediaUpload: React.ComponentType< any > ) =>
				( props: Record< string, unknown > ) => {
					received.push( props );
					return (
						<>
							<MediaUpload { ...props } />
							<div>Filter marker</div>
						</>
					);
				}
		);
		const { rerender } = render(
			<RegistryProvider value={ createTestRegistry() }>
				<MediaEditControl
					data={ { featured_media: 0 } }
					field={ field }
					onChange={ () => {} }
					featuredImageFlow
				/>
			</RegistryProvider>
		);
		expect(
			screen.getByRole( 'button', { name: 'Set featured image' } )
		).toBeInTheDocument();
		expect( screen.queryByText( 'Filter marker' ) ).not.toBeInTheDocument();

		rerender(
			<RegistryProvider value={ createTestRegistry() }>
				<MediaEditControl
					data={ { featured_media: 0 } }
					field={ field }
					onChange={ () => {} }
					isPickerFiltered
					featuredImageFlow
				/>
			</RegistryProvider>
		);
		expect(
			await screen.findByText( 'Filter marker' )
		).toBeInTheDocument();
		expect( received.at( -1 ) ).toMatchObject( {
			featuredImageFlow: true,
			unstableFeaturedImageFlow: true,
			allowedTypes: [ 'image' ],
			multiple: false,
			title: 'Featured Image',
		} );
		expect(
			screen.getByRole( 'button', { name: 'Set featured image' } )
		).toBeInTheDocument();

		removeFilter( 'editor.MediaUpload', 'test/media-upload-marker' );
		await waitForElementToBeRemoved( () =>
			screen.queryByText( 'Filter marker' )
		);
	} );

	it( 'shows a message instead of the picker without upload permission', () => {
		render(
			<RegistryProvider
				value={ createTestRegistry( { canUpload: false } ) }
			>
				<MediaEdit
					data={ { featured_media: 0 } }
					field={ field }
					onChange={ () => {} }
				/>
			</RegistryProvider>
		);
		expect(
			screen.getByText(
				'Featured Image: To edit this field, you need permission to upload media.'
			)
		).toBeInTheDocument();
		expect(
			screen.queryByRole( 'button', { name: 'Set featured image' } )
		).not.toBeInTheDocument();
	} );

	it( 'loads the full-size image for the preview unless getPreviewUrl picks another', () => {
		const attachment = {
			id: 42,
			mime_type: 'image/jpeg',
			alt_text: 'Forty-two',
			title: { rendered: '42' },
			source_url: 'https://example.com/42.jpg',
			media_details: {
				sizes: {
					large: {
						source_url: 'https://example.com/42-1024x768.jpg',
					},
				},
			},
		};
		const renderWith = ( getPreviewUrl?: () => string ) =>
			render(
				<RegistryProvider
					value={ createTestRegistry( {
						attachments: [ attachment ],
					} ) }
				>
					<MediaEditControl
						data={ { featured_media: 42 } }
						field={ field }
						onChange={ () => {} }
						getPreviewUrl={ getPreviewUrl }
					/>
				</RegistryProvider>
			);
		const preview = () => screen.getByRole( 'img', { name: 'Forty-two' } );

		const view = renderWith();
		expect( preview() ).toHaveAttribute(
			'src',
			'https://example.com/42.jpg'
		);
		view.unmount();

		renderWith( () => attachment.media_details.sizes.large.source_url );
		expect( preview() ).toHaveAttribute(
			'src',
			'https://example.com/42-1024x768.jpg'
		);
	} );

	it( 'refreshes the selected attachment preview after editing it in the media library', async () => {
		const user = userEvent.setup();
		const attachment = {
			id: 42,
			mime_type: 'image/jpeg',
			source_url: 'https://example.com/image.jpg',
			title: { rendered: 'Image' },
		};
		const registry = createTestRegistry( { attachments: [ attachment ] } );
		const view = ( id: number ) => [
			'postType',
			'attachment',
			id,
			{ context: 'view' },
		];
		const { finishResolution } = registry.dispatch( coreStore );
		finishResolution( 'getEntityRecord', view( 42 ) );
		finishResolution( 'getEntityRecord', view( 43 ) );
		const { hasFinishedResolution } = registry.select( coreStore );
		vi.spyOn( LegacyMediaUpload.prototype, 'openModal' ).mockImplementation(
			function ( this: LegacyMediaUpload ) {
				this.props.onSelect( {
					id: 42,
					url: 'https://example.com/cropped.jpg',
				} );
			}
		);

		render(
			<RegistryProvider value={ registry }>
				<MediaEdit
					data={ { featured_media: 42 } }
					field={ field }
					onChange={ () => {} }
				/>
			</RegistryProvider>
		);
		await user.click( screen.getByRole( 'button', { name: 'Replace' } ) );

		expect( hasFinishedResolution( 'getEntityRecord', view( 42 ) ) ).toBe(
			false
		);
		expect( hasFinishedResolution( 'getEntityRecord', view( 43 ) ) ).toBe(
			true
		);
	} );

	it( 'previews an image whose MIME type is empty', () => {
		render(
			<RegistryProvider
				value={ createTestRegistry( {
					attachments: [
						{
							id: 42,
							media_type: 'image',
							mime_type: '',
							alt_text: 'Forty-two',
							title: { rendered: '42' },
							source_url: 'https://example.com/42',
							media_details: {},
						},
					],
				} ) }
			>
				<MediaEditControl
					data={ { featured_media: 42 } }
					field={ field }
					onChange={ () => {} }
					isExpanded
				/>
			</RegistryProvider>
		);
		expect(
			screen.getByRole( 'img', { name: 'Forty-two' } )
		).toHaveAttribute( 'src', 'https://example.com/42' );
	} );

	it( 'trusts a non-image MIME type over media_type', () => {
		render(
			<RegistryProvider
				value={ createTestRegistry( {
					attachments: [
						{
							id: 42,
							media_type: 'image',
							mime_type: 'application/pdf',
							alt_text: 'Forty-two',
							title: { rendered: '42' },
							source_url: 'https://example.com/42.pdf',
							media_details: {},
						},
					],
				} ) }
			>
				<MediaEditControl
					data={ { featured_media: 42 } }
					field={ field }
					onChange={ () => {} }
					isExpanded
				/>
			</RegistryProvider>
		);
		expect(
			screen.queryByRole( 'img', { name: 'Forty-two' } )
		).not.toBeInTheDocument();
	} );
} );
