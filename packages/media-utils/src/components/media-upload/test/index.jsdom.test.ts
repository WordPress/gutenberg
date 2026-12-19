import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { select, dispatch } from '@wordpress/data';
import MediaUpload from '../index';
import type {
	MediaCollection,
	MediaFrame,
	MediaFrameConstructor,
	MediaFrameOptions,
	MediaModel,
	MediaUploadProps,
} from '../types';
import { invalidateAttachmentResolutions } from '../../../utils/invalidate-attachment-resolutions';

vi.mock( import( '../../../utils/invalidate-attachment-resolutions' ) );

describe( 'MediaUpload', () => {
	const props: MediaUploadProps = {
		onSelect: vi.fn(),
		render: vi.fn(),
	};

	beforeEach( () => {
		vi.clearAllMocks();
	} );

	describe( 'onClose', () => {
		it( 'invalidates the cached attachment resolutions against the default registry', () => {
			const instance = new MediaUpload( { ...props, onClose: vi.fn() } );
			// `onClose` detaches the underlying wp.media frame; stub it so the
			// method can run without the global media library being present.
			instance.frame = { detach: vi.fn() } as unknown as MediaFrame;

			instance.onClose();

			expect( invalidateAttachmentResolutions ).toHaveBeenCalledTimes(
				1
			);
			expect( invalidateAttachmentResolutions ).toHaveBeenCalledWith( {
				select,
				dispatch,
			} );
			// The frame is still detached after invalidating.
			expect( instance.frame.detach ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'invalidates even when no onClose prop is provided', () => {
			const instance = new MediaUpload( props );
			instance.frame = { detach: vi.fn() } as unknown as MediaFrame;

			instance.onClose();

			expect( invalidateAttachmentResolutions ).toHaveBeenCalledTimes(
				1
			);
			expect( invalidateAttachmentResolutions ).toHaveBeenCalledWith( {
				select,
				dispatch,
			} );
		} );

		it( 'calls the onClose prop before detaching the frame', () => {
			const onClose = vi.fn();
			const instance = new MediaUpload( { ...props, onClose } );
			instance.frame = { detach: vi.fn() } as unknown as MediaFrame;

			instance.onClose();

			expect( onClose ).toHaveBeenCalledTimes( 1 );
			expect( instance.frame.detach ).toHaveBeenCalledTimes( 1 );
		} );
	} );

	describe( 'openModal', () => {
		type MediaEventHandler = ( payload: { frame: MediaFrame } ) => void;

		function createCollection(): MediaCollection {
			return {
				models: [],
				props: { toJSON: () => ( {} ) },
				mirroring: { _hasMore: true },
				add: vi.fn(),
				single: vi.fn(),
				toJSON: () => [],
				toArray: () => [],
				more: () => ( { done: ( callback ) => callback() } ),
			};
		}

		function createFakeMedia() {
			const frames: MediaFrame[] = [];
			const listeners = new Map< string, MediaEventHandler[] >();
			const events = {
				on: vi.fn( ( event: string, callback: MediaEventHandler ) => {
					listeners.set( event, [
						...( listeners.get( event ) ?? [] ),
						callback,
					] );
				} ),
				trigger: vi.fn(
					( event: string, payload: { frame: MediaFrame } ) => {
						listeners
							.get( event )
							?.forEach( ( callback ) => callback( payload ) );
					}
				),
			};

			function createFrame( options: MediaFrameOptions ): MediaFrame {
				const handlers = new Map< string, Array< () => void > >();
				const frame = {
					options,
					el: { isConnected: true },
					$el: { addClass: vi.fn() },
					content: {
						set: vi.fn(),
						mode: vi.fn(),
						get: vi.fn(),
					},
					on: vi.fn( ( event: string, callback: () => void ) => {
						handlers.set( event, [
							...( handlers.get( event ) ?? [] ),
							callback,
						] );
					} ),
					open: vi.fn( () => {
						handlers
							.get( 'open' )
							?.forEach( ( callback ) => callback() );
					} ),
					close: vi.fn(),
					modal: { remove: vi.fn() },
					remove: vi.fn(),
					detach: vi.fn(),
				} as unknown as MediaFrame;
				frames.push( frame );
				return frame;
			}

			const Frame = function ( options: MediaFrameOptions ) {
				return createFrame( options );
			} as unknown as MediaFrameConstructor;
			Frame.extend = vi.fn(
				() => Frame
			) as unknown as MediaFrameConstructor[ 'extend' ];

			const media = {
				frame: undefined as unknown as MediaFrame,
				events,
				query: vi.fn( () => createCollection() ),
				attachment: vi.fn( (): MediaModel => ( {
					toJSON: () => ( {} ),
					trigger: vi.fn(),
				} ) ),
				model: {
					Selection: vi.fn( function () {
						return createCollection();
					} ),
				},
				view: {
					MediaFrame: {
						Select: Frame,
						Post: Frame,
					},
					settings: { post: {} },
				},
			};

			return { media, frames, events };
		}

		function setup() {
			const fake = createFakeMedia();
			( window as unknown as { wp?: unknown } ).wp = {
				media: fake.media,
			};
			return fake;
		}

		afterEach( () => {
			delete ( window as unknown as { wp?: unknown } ).wp;
		} );

		it( 'fires an open listener attached during the event on the same open', () => {
			const { media } = setup();
			const instance = new MediaUpload( props );
			const onOpen = vi.fn();

			media.events.on( 'editor:media-frame-create', ( { frame } ) => {
				frame.on( 'open', onOpen );
			} );

			instance.openModal();

			expect( onOpen ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'announces a different frame when the modal is reopened', () => {
			const { frames, events } = setup();
			const announced: MediaFrame[] = [];
			events.on( 'editor:media-frame-create', ( { frame } ) => {
				announced.push( frame );
			} );
			const instance = new MediaUpload( props );

			instance.openModal();
			instance.openModal();

			expect( frames ).toHaveLength( 2 );
			expect( announced ).toEqual( frames );
		} );

		it( 'does not announce a reused gallery frame again', () => {
			const { media, frames, events } = setup();
			const announced: MediaFrame[] = [];
			events.on( 'editor:media-frame-create', ( { frame } ) => {
				announced.push( frame );
			} );
			const instance = new MediaUpload( { ...props, gallery: true } );

			instance.openModal();
			instance.openModal();

			expect( frames ).toHaveLength( 1 );
			expect( announced ).toEqual( frames );
			expect( media.frame ).toBe( frames[ 0 ] );
		} );

		it( 'announces only the final frame in the featured image flow', () => {
			const { media, frames, events } = setup();
			const announced: MediaFrame[] = [];
			events.on( 'editor:media-frame-create', ( { frame } ) => {
				announced.push( frame );
			} );
			const instance = new MediaUpload( {
				...props,
				featuredImageFlow: true,
			} );

			instance.openModal();

			expect( frames ).toHaveLength( 2 );
			expect( announced ).toEqual( [ frames[ 1 ] ] );
			expect( media.frame ).toBe( frames[ 1 ] );
		} );
	} );
} );
