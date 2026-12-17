import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { useDispatch } from '@wordpress/data';
import PlaylistTrackEdit from '../edit';
import { PlaylistContext } from '../../playlist/context';
import { useUploadMediaFromBlobURL } from '../../utils/hooks';
import type { PlaylistTrackAttributes, PlaylistTrackContext } from '../types';

interface MockMediaReplaceFlowProps {
	className?: string;
	name?: string;
	onSelect: ( media?: Record< string, unknown > ) => void;
	onError?: ( message: string ) => void;
	onReset?: () => void;
	[ key: string ]: unknown;
}

let mockMediaReplaceFlowProps: MockMediaReplaceFlowProps | undefined;
// The sidebar's audio and track image controls are `MediaReplaceFlow`s too,
// which `MediaControl` renders with a class name of its own.
let mockTrackAudioMediaReplaceFlowProps: MockMediaReplaceFlowProps | undefined;
let mockTrackImageMediaReplaceFlowProps: MockMediaReplaceFlowProps | undefined;

vi.mock( import( '@wordpress/block-editor' ), ( async () => {
	const { default: PlainText } =
		await import( '../../../../block-editor/src/components/plain-text' );

	return {
		store: {},
		BlockControls: ( { children }: { children?: ReactNode } ) => (
			<div>{ children }</div>
		),
		BlockIcon: () => <span />,
		InspectorControls: ( {
			children,
			group = 'default',
		}: {
			children?: ReactNode;
			group?: string;
		} ) => <div data-testid={ `inspector-${ group }` }>{ children }</div>,
		MediaPlaceholder: () => <div />,
		MediaReplaceFlow: ( props: MockMediaReplaceFlowProps ) => {
			if ( ! props.className ) {
				mockMediaReplaceFlowProps = props;
			} else if (
				( props.allowedTypes as string[] | undefined )?.includes(
					'image'
				)
			) {
				mockTrackImageMediaReplaceFlowProps = props;
			} else {
				mockTrackAudioMediaReplaceFlowProps = props;
			}
			const { name, onSelect } = props;
			return <button onClick={ () => onSelect( {} ) }>{ name }</button>;
		},
		MediaUpload: ( {
			render: renderMediaUpload,
		}: {
			render: ( obj: { open: () => void } ) => ReactNode;
		} ) => renderMediaUpload( { open: vi.fn() } ),
		MediaUploadCheck: ( { children }: { children?: ReactNode } ) => (
			<div>{ children }</div>
		),
		PlainText,
		useBlockProps: vi.fn( () => ( {} ) ),
	};
} ) as never );

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => {
	const data = await importOriginal();
	const mockUseDispatch = vi.fn();
	// `MediaControl` reads the block editor settings straight from the store;
	// everything else keeps the real `useSelect`.
	const mockUseSelect = (
		mapSelect: ( ( select: unknown ) => unknown ) | string,
		...rest: unknown[]
	) =>
		typeof mapSelect === 'function'
			? ( data.useSelect as ( ...args: unknown[] ) => unknown )(
					mapSelect,
					...rest
				)
			: { getSettings: () => ( {} ) };

	return new Proxy( data, {
		get( target, property ) {
			if ( property === 'useDispatch' ) {
				return mockUseDispatch;
			}
			if ( property === 'useSelect' ) {
				return mockUseSelect;
			}

			return target[ property as keyof typeof target ];
		},
	} );
} );

vi.mock( import( '@wordpress/notices' ), () => ( {
	store: 'core/notices' as never,
} ) );

vi.mock( import( '../../utils/hooks' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useUploadMediaFromBlobURL: vi.fn(),
} ) );

// The handler only forwards the message to a notice, so its text is
// irrelevant to what these tests check.
const UPLOAD_ERROR = 'Upload failed.';

const defaultAttributes: PlaylistTrackAttributes = {
	id: 1,
	src: 'https://example.com/song.mp3',
	type: 'audio',
	album: 'Great Album',
	artist: 'The Artist',
	image: 'https://example.com/cover.jpg',
	imageAlt: 'A bright abstract track image',
	length: '3:45',
	title: 'Song One',
};

function renderEdit(
	props: {
		attributes?: Partial< PlaylistTrackAttributes >;
		context?: Partial< PlaylistTrackContext >;
		clientId?: string;
		isSelected?: boolean;
		currentTrackClientId?: string | null;
		setCurrentTrackClientId?: ( id: string | null ) => void;
		removeTrack?: ( id: string ) => void;
	} = {}
) {
	const setAttributes = vi.fn();
	const setCurrentTrackClientId = props.setCurrentTrackClientId || vi.fn();
	const removeTrack = props.removeTrack || vi.fn();

	const view = render(
		<PlaylistContext.Provider
			value={ {
				currentTrackClientId: props.currentTrackClientId ?? null,
				setCurrentTrackClientId,
				removeTrack,
			} }
		>
			<PlaylistTrackEdit
				attributes={ {
					...defaultAttributes,
					...props.attributes,
				} }
				setAttributes={ setAttributes }
				context={ {
					showArtists: true,
					showImages: true,
					...props.context,
				} }
				clientId={ props.clientId || 'playlist-track-client-id' }
				isSelected={ props.isSelected ?? false }
				name="core/playlist-track"
				className=""
			/>
		</PlaylistContext.Provider>
	);

	return {
		setAttributes,
		setCurrentTrackClientId,
		removeTrack,
		container: view.container,
	};
}

describe( 'PlaylistTrackEdit', () => {
	beforeEach( () => {
		mockMediaReplaceFlowProps = undefined;
		mockTrackAudioMediaReplaceFlowProps = undefined;
		mockTrackImageMediaReplaceFlowProps = undefined;
		( useDispatch as Mock ).mockReturnValue( {
			createErrorNotice: vi.fn(),
		} );
		( useUploadMediaFromBlobURL as Mock ).mockClear();
	} );

	it( 'shows the title control for a single selected playlist track', () => {
		renderEdit( { isSelected: true } );

		expect(
			screen.getByRole( 'textbox', { name: 'Title' } )
		).toBeInTheDocument();
	} );

	it( 'shows the replace track control for a single selected playlist track', () => {
		renderEdit( { isSelected: true } );

		expect( mockMediaReplaceFlowProps ).toBeDefined();
	} );

	it( 'does not show the replace track control when multiple playlist tracks are selected', () => {
		renderEdit( { isSelected: false } );

		expect( mockMediaReplaceFlowProps ).toBeUndefined();
	} );

	it( 'does not show the title control when multiple playlist tracks are selected', () => {
		// The track inspector only renders for the selected block, or for the
		// first block of a same-type multi-selection, where `isSelected` is
		// false.
		renderEdit( { isSelected: false } );

		expect(
			screen.queryByRole( 'textbox', { name: 'Title' } )
		).not.toBeInTheDocument();
		expect(
			screen.getByRole( 'textbox', { name: 'Artist' } )
		).toBeInTheDocument();
		expect(
			screen.getByRole( 'textbox', { name: 'Album' } )
		).toBeInTheDocument();
	} );

	it( 'shows the track details in the content tab', () => {
		renderEdit( { isSelected: true } );

		// The Media panel fills the content tab too, so find the content
		// slot that holds the track details.
		const contentTab = screen
			.getAllByTestId( 'inspector-content' )
			.find( ( slot ) =>
				within( slot ).queryByRole( 'textbox', { name: 'Title' } )
			)!;
		for ( const name of [ 'Title', 'Artist', 'Album' ] ) {
			expect(
				within( contentTab ).getByRole( 'textbox', { name } )
			).toBeInTheDocument();
		}
		expect(
			within( contentTab ).getByLabelText( 'Alternative text' )
		).toBeInTheDocument();
		expect(
			screen.queryByTestId( 'inspector-default' )
		).not.toBeInTheDocument();
	} );

	it( 'resets all track details from the panel menu', () => {
		const { setAttributes } = renderEdit( { isSelected: true } );

		fireEvent.click(
			screen.getByRole( 'button', { name: 'Settings options' } )
		);
		fireEvent.click(
			screen.getByRole( 'menuitem', { name: 'Reset all' } )
		);

		expect( setAttributes ).toHaveBeenCalledWith( {
			title: undefined,
			artist: undefined,
			album: undefined,
			image: undefined,
			imageAlt: undefined,
		} );
	} );

	it( 'keeps the title when resetting all details of a multi-selection', () => {
		const { setAttributes } = renderEdit( { isSelected: false } );

		fireEvent.click(
			screen.getByRole( 'button', { name: 'Settings options' } )
		);
		fireEvent.click(
			screen.getByRole( 'menuitem', { name: 'Reset all' } )
		);

		expect( setAttributes ).toHaveBeenCalledWith( {
			artist: undefined,
			album: undefined,
			image: undefined,
			imageAlt: undefined,
		} );
	} );

	it( 'offers to add audio from the toolbar and the sidebar before a track has audio', () => {
		renderEdit( {
			attributes: { blob: undefined, id: undefined, src: undefined },
			isSelected: true,
		} );

		expect( mockMediaReplaceFlowProps ).toEqual(
			expect.objectContaining( { name: 'Add audio' } )
		);
		expect( mockTrackAudioMediaReplaceFlowProps ).toEqual(
			expect.objectContaining( {
				allowedTypes: [ 'audio' ],
				mediaURL: undefined,
			} )
		);
		expect(
			screen.getByRole( 'heading', { name: 'Media' } )
		).toBeInTheDocument();
	} );

	it( 'shows the track audio as a media control in the sidebar', () => {
		renderEdit( { isSelected: true } );

		expect( mockMediaReplaceFlowProps ).toEqual(
			expect.objectContaining( { name: 'Replace' } )
		);
		expect( mockTrackAudioMediaReplaceFlowProps ).toEqual(
			expect.objectContaining( {
				mediaId: 1,
				mediaURL: 'https://example.com/song.mp3',
			} )
		);
		expect(
			screen.getByRole( 'button', { name: /song\.mp3/ } )
		).toBeInTheDocument();
	} );

	it( 'does not show the media panel when multiple playlist tracks are selected', () => {
		renderEdit( { isSelected: false } );

		expect( mockTrackAudioMediaReplaceFlowProps ).toBeUndefined();
		expect(
			screen.queryByRole( 'heading', { name: 'Media' } )
		).not.toBeInTheDocument();
	} );

	it( 'sets the track audio from the sidebar media control', () => {
		const { setAttributes } = renderEdit( {
			attributes: { blob: undefined, id: undefined, src: undefined },
			isSelected: true,
		} );

		act( () => {
			mockTrackAudioMediaReplaceFlowProps!.onSelect( {
				id: 3,
				url: 'https://example.com/new-song.mp3',
				title: 'New Song',
			} );
		} );

		expect( setAttributes ).toHaveBeenCalledWith(
			expect.objectContaining( {
				id: 3,
				src: 'https://example.com/new-song.mp3',
				title: 'New Song',
			} )
		);
	} );

	it( 'resets the track and the details that came with its audio', () => {
		const { setAttributes } = renderEdit( { isSelected: true } );

		act( () => {
			mockTrackAudioMediaReplaceFlowProps!.onReset!();
		} );

		expect( setAttributes ).toHaveBeenCalledWith( {
			blob: undefined,
			id: undefined,
			src: undefined,
			album: undefined,
			artist: undefined,
			image: undefined,
			imageAlt: undefined,
			length: undefined,
			title: undefined,
		} );
	} );

	it( 'allows the track image alternative text to be edited', () => {
		const { setAttributes } = renderEdit();

		expect(
			screen.getByRole( 'link', {
				name: /Describe the purpose of the image\./,
			} )
		).toHaveAttribute(
			'href',
			'https://www.w3.org/WAI/tutorials/images/decision-tree/'
		);
		expect(
			screen.queryByText( 'Leave empty if decorative.' )
		).not.toBeInTheDocument();

		fireEvent.change( screen.getByLabelText( 'Alternative text' ), {
			target: { value: 'A silver microphone on a red background' },
		} );

		expect( setAttributes ).toHaveBeenCalledWith( {
			imageAlt: 'A silver microphone on a red background',
		} );
	} );

	it( 'does not show the alternative text control without a track image', () => {
		renderEdit( {
			attributes: {
				image: undefined,
				imageAlt: undefined,
			},
		} );

		expect(
			screen.queryByLabelText( 'Alternative text' )
		).not.toBeInTheDocument();
	} );

	it( 'shows the track image as a media control in the sidebar', () => {
		renderEdit( { isSelected: true } );

		expect( mockTrackImageMediaReplaceFlowProps ).toEqual(
			expect.objectContaining( {
				allowedTypes: [ 'image' ],
				mediaURL: 'https://example.com/cover.jpg',
			} )
		);
		// MediaControl shows the filename; the old full-size preview <img> is gone.
		expect(
			screen.getByRole( 'button', { name: /cover\.jpg/ } )
		).toBeInTheDocument();
		expect(
			screen.queryByRole( 'img', { name: 'Preview of the track image' } )
		).not.toBeInTheDocument();
	} );

	it( 'sets the track image from the sidebar media control', () => {
		const { setAttributes } = renderEdit( {
			attributes: { image: undefined, imageAlt: undefined },
			isSelected: true,
		} );

		act( () => {
			mockTrackImageMediaReplaceFlowProps!.onSelect( {
				url: 'https://example.com/new-cover.jpg',
				alt: 'A new cover',
			} );
		} );

		expect( setAttributes ).toHaveBeenCalledWith( {
			image: 'https://example.com/new-cover.jpg',
			imageAlt: 'A new cover',
		} );
	} );

	it( 'does not persist blob URLs while a track image is uploading', () => {
		const { setAttributes } = renderEdit( {
			attributes: { image: undefined, imageAlt: undefined },
			isSelected: true,
		} );

		act( () => {
			mockTrackImageMediaReplaceFlowProps!.onSelect( {
				url: 'blob:https://example.com/45e33d48-3988-4796-a642-99aa95f91feb',
				alt: 'Uploading',
			} );
		} );

		expect( setAttributes ).not.toHaveBeenCalled();
	} );

	it( 'keeps the existing track image when a replace upload fails', () => {
		const { setAttributes } = renderEdit( { isSelected: true } );

		act( () => {
			mockTrackImageMediaReplaceFlowProps!.onSelect( undefined );
		} );

		expect( setAttributes ).not.toHaveBeenCalled();
	} );

	it( 'shows a dismissible error notice when a track image upload fails', () => {
		const createErrorNotice = vi.fn();
		( useDispatch as Mock ).mockReturnValue( { createErrorNotice } );
		renderEdit( { isSelected: true } );

		act( () => {
			mockTrackImageMediaReplaceFlowProps!.onError!(
				'<p>Server said no.</p>'
			);
		} );

		expect( createErrorNotice ).toHaveBeenCalledWith( 'Server said no.', {
			type: 'snackbar',
			explicitDismiss: true,
		} );
	} );

	it( 'removes the track image and its alternative text from the sidebar media control', () => {
		const { setAttributes } = renderEdit( { isSelected: true } );

		act( () => {
			mockTrackImageMediaReplaceFlowProps!.onReset!();
		} );

		expect( setAttributes ).toHaveBeenCalledWith( {
			image: undefined,
			imageAlt: undefined,
		} );
	} );

	it( 'sets the selected track as the current track', () => {
		const { setCurrentTrackClientId } = renderEdit( {
			currentTrackClientId: 'another-track-client-id',
			isSelected: true,
		} );

		expect( setCurrentTrackClientId ).toHaveBeenCalledWith(
			'playlist-track-client-id'
		);
	} );

	it( 'does not set a selected placeholder track as the current track', () => {
		const { setCurrentTrackClientId } = renderEdit( {
			attributes: {
				blob: undefined,
				src: undefined,
			},
			currentTrackClientId: 'another-track-client-id',
			isSelected: true,
		} );

		expect( setCurrentTrackClientId ).not.toHaveBeenCalled();
	} );

	it( 'uploads temporary blob tracks', () => {
		renderEdit( {
			attributes: {
				blob: 'blob:https://example.com/temporary-track',
				length: undefined,
				src: undefined,
			},
		} );

		expect( useUploadMediaFromBlobURL ).toHaveBeenCalledWith(
			expect.objectContaining( {
				url: 'blob:https://example.com/temporary-track',
			} )
		);
		const trackButton = screen.getByRole( 'button', {
			name: /Song One/,
		} );

		expect(
			within( trackButton ).getByRole( 'presentation', { hidden: true } )
		).toBeInTheDocument();
	} );

	it( 'removes the track when its initial upload fails', () => {
		const createErrorNotice = vi.fn();
		const removeBlock = vi.fn();
		( useDispatch as Mock ).mockReturnValue( {
			createErrorNotice,
			removeBlock,
		} );

		const { removeTrack } = renderEdit( {
			attributes: {
				blob: 'blob:https://example.com/temporary-track',
				id: undefined,
				length: undefined,
				src: undefined,
			},
			clientId: 'temporary-track',
		} );

		const { onError } = ( useUploadMediaFromBlobURL as Mock ).mock
			.calls[ 0 ][ 0 ];
		act( () => {
			onError( UPLOAD_ERROR );
		} );

		expect( createErrorNotice ).toHaveBeenCalled();
		// The playlist owns its inner blocks: removing the track directly
		// would take an unmodified playlist with it.
		expect( removeTrack ).toHaveBeenCalledWith( 'temporary-track' );
		expect( removeBlock ).not.toHaveBeenCalled();
	} );

	// `onUploadError` also fires when replacing an existing track's media, so
	// removing the block unconditionally would discard the original track.
	it( 'keeps a track that already has a source when an upload fails', () => {
		const createErrorNotice = vi.fn();
		const removeBlock = vi.fn();
		( useDispatch as Mock ).mockReturnValue( {
			createErrorNotice,
			removeBlock,
		} );

		const { setAttributes } = renderEdit( {
			clientId: 'existing-track',
			isSelected: true,
		} );

		// A failed replacement is reported by MediaReplaceFlow, not the
		// blob uploader, which never runs for a track that has a source.
		act( () => {
			mockMediaReplaceFlowProps!.onError!( UPLOAD_ERROR );
		} );

		expect( createErrorNotice ).toHaveBeenCalled();
		expect( removeBlock ).not.toHaveBeenCalled();
		// The original track is left untouched, so its source still plays.
		expect( setAttributes ).not.toHaveBeenCalled();
		expect(
			screen.getByRole( 'button', { name: /Song One/ } )
		).toBeInTheDocument();
	} );

	it( 'preserves the current track when a replacement upload fails', () => {
		const { setAttributes } = renderEdit( { isSelected: true } );

		mockMediaReplaceFlowProps!.onSelect();

		expect( setAttributes ).toHaveBeenCalledTimes( 1 );
		// Strict, so keys set to `undefined`, which would clear the track's
		// details, also fail the assertion.
		expect( setAttributes.mock.calls[ 0 ][ 0 ] ).toStrictEqual( {
			blob: undefined,
		} );
	} );

	it( 'accepts raw uploaded attachment data when replacing a track', () => {
		const { setAttributes } = renderEdit( { isSelected: true } );

		mockMediaReplaceFlowProps!.onSelect( {
			id: 2,
			source_url: 'https://example.com/replacement.mp3',
			title: { raw: 'Replacement &amp; Track' },
		} );

		expect( setAttributes ).toHaveBeenCalledWith(
			expect.objectContaining( {
				blob: undefined,
				id: 2,
				src: 'https://example.com/replacement.mp3',
				title: 'Replacement & Track',
			} )
		);
	} );
} );
