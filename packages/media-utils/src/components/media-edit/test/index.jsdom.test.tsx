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
import { addFilter, removeFilter } from '@wordpress/hooks';
import { resetLocaleData, setLocaleData } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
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
		removeFilter( 'editor.MediaUpload', 'test/media-upload-marker' );
		resetLocaleData();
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

	it.each( [
		[ 'left-to-right', 'ltr', 'Move left' ],
		[ 'right-to-left', 'rtl', 'Move right' ],
	] )(
		'names the button that moves an item to the start in %s languages after its direction',
		async ( _name, direction, label ) => {
			setLocaleData( { 'text direction\u0004ltr': [ direction ] } );
			const onChange = vi.fn();
			render(
				<RegistryProvider
					value={ createTestRegistry( {
						attachments: [ 1, 2 ].map( ( id ) => ( {
							id,
							mime_type: 'image/jpeg',
							title: { rendered: `Image ${ id }` },
							source_url: `https://example.com/${ id }.jpg`,
							media_details: {},
						} ) ),
					} ) }
				>
					<MediaEditControl
						data={ { featured_media: [ 1, 2 ] } }
						field={ field }
						onChange={ onChange }
						isExpanded
						multiple
					/>
				</RegistryProvider>
			);

			const [ , secondItemButton ] = screen.getAllByRole( 'button', {
				name: label,
			} );
			await userEvent.click( secondItemButton );
			expect( onChange ).toHaveBeenCalledWith( {
				featured_media: [ 2, 1 ],
			} );
		}
	);
} );
