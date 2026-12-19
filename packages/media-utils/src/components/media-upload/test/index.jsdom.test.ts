import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { select, dispatch } from '@wordpress/data';
import MediaUpload from '../index';
import type { MediaFrame, MediaUploadProps } from '../types';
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

	function createFrame( calls?: string[] ) {
		const frame = {
			$el: { addClass: vi.fn() },
			on: vi.fn( ( event: string ) => {
				calls?.push( `on:${ event }` );
			} ),
			off: vi.fn(),
			open: vi.fn( () => {
				calls?.push( 'open' );
			} ),
			close: vi.fn(),
			modal: { remove: vi.fn() },
			remove: vi.fn(),
		};
		return {
			frame: frame as unknown as MediaFrame,
			on: frame.on,
			off: frame.off,
			open: frame.open,
		};
	}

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

	describe( 'initializeListeners', () => {
		it( 'binds listeners with the component as context', () => {
			const instance = new MediaUpload( props );
			const { frame, on } = createFrame();
			instance.frame = frame;

			instance.initializeListeners();

			expect( on ).toHaveBeenCalledTimes( 4 );
			expect( on ).toHaveBeenNthCalledWith(
				1,
				'select',
				instance.onSelect,
				instance
			);
			expect( on ).toHaveBeenNthCalledWith(
				2,
				'update',
				instance.onUpdate,
				instance
			);
			expect( on ).toHaveBeenNthCalledWith(
				3,
				'open',
				instance.onOpen,
				instance
			);
			expect( on ).toHaveBeenNthCalledWith(
				4,
				'close',
				instance.onClose,
				instance
			);
		} );

		it( 'removes its frame listeners with the component as context on unmount', () => {
			const instance = new MediaUpload( props );
			const { frame, off } = createFrame();
			instance.frame = frame;

			instance.componentWillUnmount();

			expect( off ).toHaveBeenCalledWith( null, null, instance );
		} );
	} );

	describe( 'openModal', () => {
		let trigger: ReturnType< typeof vi.fn >;

		beforeEach( () => {
			trigger = vi.fn();
			( window as unknown as { wp?: unknown } ).wp = {
				media: { events: { trigger } },
			};
		} );

		afterEach( () => {
			delete ( window as unknown as { wp?: unknown } ).wp;
		} );

		it( 'announces a new frame after binding listeners and before opening it', () => {
			const calls: string[] = [];
			const instance = new MediaUpload( props );
			const { frame } = createFrame( calls );
			instance.buildAndSetSingleMediaFrame = () => {
				instance.frame = frame;
			};
			trigger.mockImplementation( ( event: string ) => {
				calls.push( `event:${ event }` );
			} );

			instance.openModal();

			expect( trigger ).toHaveBeenCalledTimes( 1 );
			expect( trigger ).toHaveBeenCalledWith(
				'editor:media-frame-create',
				{ frame }
			);
			expect( calls ).toEqual( [
				'on:select',
				'on:update',
				'on:open',
				'on:close',
				'event:editor:media-frame-create',
				'open',
			] );
		} );

		it( 'announces a frame again when reopening builds a new frame', () => {
			const instance = new MediaUpload( props );
			const frames = [ createFrame(), createFrame() ];
			let next = 0;
			instance.buildAndSetSingleMediaFrame = () => {
				instance.frame = frames[ next++ ].frame;
			};

			instance.openModal();
			instance.openModal();

			expect( trigger ).toHaveBeenCalledTimes( 2 );
			expect( trigger ).toHaveBeenNthCalledWith(
				1,
				'editor:media-frame-create',
				{ frame: frames[ 0 ].frame }
			);
			expect( trigger ).toHaveBeenNthCalledWith(
				2,
				'editor:media-frame-create',
				{ frame: frames[ 1 ].frame }
			);
		} );

		it( 'does not announce a reused gallery frame again', () => {
			const instance = new MediaUpload( { ...props, gallery: true } );
			const { frame } = createFrame();
			instance.buildAndSetGalleryFrame = () => {
				instance.frame ??= frame;
			};

			instance.openModal();
			instance.openModal();

			expect( trigger ).toHaveBeenCalledTimes( 1 );
			expect( trigger ).toHaveBeenCalledWith(
				'editor:media-frame-create',
				{ frame }
			);
		} );

		it( 'announces only the final frame in the featured image flow', () => {
			const instance = new MediaUpload( {
				...props,
				featuredImageFlow: true,
			} );
			const singleFrame = createFrame();
			const featuredFrame = createFrame();
			instance.buildAndSetSingleMediaFrame = () => {
				instance.frame = singleFrame.frame;
			};
			instance.buildAndSetFeatureImageFrame = () => {
				instance.frame = featuredFrame.frame;
			};

			instance.openModal();

			expect( trigger ).toHaveBeenCalledTimes( 1 );
			expect( trigger ).toHaveBeenCalledWith(
				'editor:media-frame-create',
				{ frame: featuredFrame.frame }
			);
		} );
	} );
} );
