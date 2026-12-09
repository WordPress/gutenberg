import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useDispatch, useSelect } from '@wordpress/data';
import PlaylistEdit from '../edit';
import type { PlaylistAttributes } from '../types';

interface MockTrackBlock {
	clientId: string;
	attributes: Record< string, unknown >;
}

let mediaPlaceholderProps: Record< string, unknown > | undefined;
let mediaReplaceFlowProps: Record< string, unknown > | undefined;
// The tracks the playlist holds. The inner blocks mock renders these, so a
// test can look at what ended up in the tracklist.
let mockTracks: MockTrackBlock[] = [];

vi.mock( import( '@wordpress/block-editor' ), ( () => ( {
	store: {},
	BlockControls: ( { children }: { children?: ReactNode } ) => (
		<div>{ children }</div>
	),
	BlockIcon: () => <span />,
	InspectorControls: ( { children }: { children?: ReactNode } ) => (
		<div>{ children }</div>
	),
	MediaPlaceholder: ( props: Record< string, unknown > ) => {
		mediaPlaceholderProps = props;
		return <div />;
	},
	MediaReplaceFlow: ( props: {
		name?: string;
		onSelect: ( media: Record< string, unknown > ) => void;
	} ) => {
		mediaReplaceFlowProps = props;
		return (
			<button
				onClick={ () =>
					props.onSelect( {
						id: 2,
						url: 'https://example.com/second-track.mp3',
						title: 'Second track',
					} )
				}
			>
				{ props.name }
			</button>
		);
	},
	useBlockProps: () => ( { className: 'wp-block-playlist' } ),
	useInnerBlocksProps: ( blockProps: Record< string, unknown > ) => ( {
		...blockProps,
		children: mockTracks.map( ( track ) => (
			<li key={ track.clientId } data-testid="playlist-track">
				{ track.attributes.title as string }
			</li>
		) ),
	} ),
	__experimentalColorGradientSettingsDropdown: () => <div />,
	__experimentalUseMultipleOriginColorsAndGradients: () => ( {
		colors: [],
		gradients: [],
		disableCustomColors: true,
		disableCustomGradients: true,
	} ),
} ) ) as never );

vi.mock( import( '@wordpress/blocks' ), () => ( {
	createBlock: vi.fn(
		( name: string, attributes?: Record< string, unknown > ) =>
			( {
				name,
				attributes,
				clientId: 'new-track',
			} ) as never
	),
} ) );

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useDispatch: vi.fn(),
	useSelect: vi.fn(),
} ) );

vi.mock( import( '@wordpress/notices' ), () => ( {
	store: {} as never,
} ) );

vi.mock( import( '../../utils/caption' ), () => ( {
	Caption: () => <figcaption />,
} ) );

vi.mock( import( '../../utils/hooks' ), () => ( {
	useToolsPanelDropdownMenuProps: () => ( {} ) as never,
} ) );

vi.mock( import( '../../utils/waveform-player' ), () => ( {
	WaveformPlayer: () => <div />,
} ) );

const defaultAttributes: PlaylistAttributes = {
	type: 'audio',
	order: 'asc',
	showTracklist: true,
	showNumbers: true,
	showImages: true,
	showPlayButtonArtwork: false,
	showArtists: true,
	showTrackLength: true,
	waveformStyle: 'bars',
};

describe( 'PlaylistEdit', () => {
	let replaceInnerBlocks: Mock;
	let insertBlocks: Mock;
	let selectBlock: Mock;

	// The playlist reads its tracks from the store and changes them through
	// dispatched actions. Keeping a list here lets a test assert which tracks
	// the playlist ends up with, rather than which action it reached for.
	const trackStore = ( initial: MockTrackBlock[] ) => {
		mockTracks = initial;
		( useSelect as Mock ).mockImplementation( () => ( {
			innerBlockTracks: mockTracks,
		} ) );
		insertBlocks.mockImplementation(
			( blocks: MockTrackBlock[], index?: number ) => {
				const at = index ?? mockTracks.length;
				mockTracks = [
					...mockTracks.slice( 0, at ),
					...blocks,
					...mockTracks.slice( at ),
				];
			}
		);
		replaceInnerBlocks.mockImplementation(
			( _clientId: string, next: MockTrackBlock[] ) => {
				mockTracks = next;
			}
		);
	};
	const trackClientIds = () => mockTracks.map( ( track ) => track.clientId );

	beforeEach( () => {
		mediaPlaceholderProps = undefined;
		mediaReplaceFlowProps = undefined;
		replaceInnerBlocks = vi.fn();
		insertBlocks = vi.fn();
		selectBlock = vi.fn();
		( useDispatch as Mock ).mockReturnValue( {
			createErrorNotice: vi.fn(),
			replaceInnerBlocks,
			insertBlocks,
			selectBlock,
			__unstableMarkNextChangeAsNotPersistent: vi.fn(),
		} );
		trackStore( [
			{
				clientId: 'track-1',
				attributes: {
					id: 1,
					src: 'https://example.com/audio.mp3',
					title: 'Sample track',
				},
			},
		] );
	} );

	it( 'lets users select audio tracks individually from the Media Library', () => {
		trackStore( [] );

		render(
			<PlaylistEdit
				attributes={ defaultAttributes }
				clientId="playlist-1"
				insertBlocksAfter={ vi.fn() }
				isSelected={ false }
				setAttributes={ vi.fn() }
				name="core/playlist"
				context={ {} }
				className=""
			/>
		);

		expect( mediaPlaceholderProps!.multiple ).toBe( 'add' );
	} );

	it( 'lets users select additional audio tracks individually from the Media Library', () => {
		render(
			<PlaylistEdit
				attributes={ defaultAttributes }
				clientId="playlist-1"
				insertBlocksAfter={ vi.fn() }
				isSelected={ false }
				setAttributes={ vi.fn() }
				name="core/playlist"
				context={ {} }
				className=""
			/>
		);

		expect( mediaReplaceFlowProps!.multiple ).toBe( 'add' );
	} );

	it( 'keeps track blocks mounted when the tracklist is hidden', () => {
		render(
			<PlaylistEdit
				attributes={ {
					...defaultAttributes,
					showTracklist: false,
				} }
				clientId="playlist-1"
				insertBlocksAfter={ vi.fn() }
				isSelected={ false }
				setAttributes={ vi.fn() }
				name="core/playlist"
				context={ {} }
				className=""
			/>
		);

		const tracklist = screen.getByRole( 'list' );

		expect( tracklist ).toHaveClass(
			'wp-block-playlist__tracklist-is-hidden'
		);
		expect( screen.getByTestId( 'playlist-track' ) ).toBeInTheDocument();
	} );

	it( 'preserves placeholder tracks when adding tracks', () => {
		trackStore( [
			{
				clientId: 'track-1',
				attributes: {
					id: 1,
					src: 'https://example.com/audio.mp3',
					title: 'Sample track',
				},
			},
			// A track the user added but has not filled in yet.
			{ clientId: 'placeholder-track', attributes: {} },
		] );

		render(
			<PlaylistEdit
				attributes={ defaultAttributes }
				clientId="playlist-1"
				insertBlocksAfter={ vi.fn() }
				isSelected={ false }
				setAttributes={ vi.fn() }
				name="core/playlist"
				context={ {} }
				className=""
			/>
		);

		fireEvent.click( screen.getByRole( 'button', { name: 'Add track' } ) );

		expect( trackClientIds() ).toEqual( [
			'track-1',
			'placeholder-track',
			'new-track',
		] );
	} );

	it( 'adds tracks from the add track control', () => {
		render(
			<PlaylistEdit
				attributes={ defaultAttributes }
				clientId="playlist-1"
				insertBlocksAfter={ vi.fn() }
				isSelected={ false }
				setAttributes={ vi.fn() }
				name="core/playlist"
				context={ {} }
				className=""
			/>
		);

		fireEvent.click(
			screen.getByRole( 'button', {
				name: 'Add track',
			} )
		);

		expect( trackClientIds() ).toEqual( [ 'track-1', 'new-track' ] );
		expect( selectBlock ).toHaveBeenCalledWith( 'new-track' );
	} );

	describe( 'Order', () => {
		const tracksTitled = ( ...titles: string[] ) =>
			titles.map( ( title ) => ( {
				clientId: title.toLowerCase(),
				attributes: {
					src: `https://example.com/${ title }.mp3`,
					title,
				},
			} ) );

		const renderPlaylist = ( attributes: Partial< PlaylistAttributes > ) =>
			render(
				<PlaylistEdit
					attributes={ { ...defaultAttributes, ...attributes } }
					clientId="playlist-1"
					insertBlocksAfter={ vi.fn() }
					isSelected={ false }
					setAttributes={ vi.fn() }
					name="core/playlist"
					context={ {} }
					className=""
				/>
			);

		const orderControl = () =>
			screen.getByRole( 'combobox', { name: 'Order' } );

		it( 'shows the order when the tracks are in it', () => {
			trackStore( tracksTitled( 'Apple', 'Zebra' ) );

			renderPlaylist( { order: 'asc' } );

			expect( orderControl() ).toHaveTextContent( 'Ascending' );
		} );

		it( 'shows a custom order when the tracks are not in the chosen order', () => {
			trackStore( tracksTitled( 'Zebra', 'Apple', 'Mango' ) );

			renderPlaylist( { order: 'asc' } );

			expect( orderControl() ).toHaveTextContent( 'Custom' );
		} );

		it( 'sorts the tracks when choosing the order the setting was last set to', async () => {
			const user = userEvent.setup();
			trackStore( tracksTitled( 'Zebra', 'Apple' ) );

			renderPlaylist( { order: 'asc' } );

			await user.click( orderControl() );
			await user.click(
				await screen.findByRole( 'option', { name: 'Ascending' } )
			);

			expect( trackClientIds() ).toEqual( [ 'apple', 'zebra' ] );
		} );
	} );
} );
