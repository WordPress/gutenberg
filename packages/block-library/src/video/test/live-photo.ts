import { beforeEach, describe, expect, it, vi } from 'vitest';
import { prefersReducedMotion } from '../../utils/reduced-motion';
import {
	handleLivePhotoEvent,
	isLivePhoto,
	LIVE_PHOTO_ATTRIBUTES,
} from '../live-photo';

vi.mock( import( '../../utils/reduced-motion' ), () => ( {
	prefersReducedMotion: vi.fn(),
} ) );

describe( 'isLivePhoto', () => {
	it( 'matches a muted, looping, inline video that neither autoplays nor shows controls', () => {
		expect( isLivePhoto( LIVE_PHOTO_ATTRIBUTES ) ).toBe( true );
	} );

	it( 'does not match when controls are shown', () => {
		expect(
			isLivePhoto( { ...LIVE_PHOTO_ATTRIBUTES, controls: true } )
		).toBe( false );
	} );

	it.each( [ 'loop', 'muted', 'playsInline' ] )(
		'does not match when %s is missing',
		( attribute ) => {
			expect(
				isLivePhoto( {
					...LIVE_PHOTO_ATTRIBUTES,
					[ attribute ]: false,
				} )
			).toBe( false );
		}
	);

	it( 'does not match an autoplaying loop, which plays like a GIF', () => {
		expect(
			isLivePhoto( { ...LIVE_PHOTO_ATTRIBUTES, autoplay: true } )
		).toBe( false );
	} );

	it( 'does not match a default video block', () => {
		expect( isLivePhoto( { controls: true } ) ).toBe( false );
	} );

	it( 'handles missing attributes', () => {
		expect( isLivePhoto() ).toBe( false );
		expect( isLivePhoto( {} ) ).toBe( false );
	} );
} );

describe( 'handleLivePhotoEvent', () => {
	beforeEach( () => {
		vi.mocked( prefersReducedMotion ).mockReturnValue( false );
	} );

	function createVideo( { paused = true, focusVisible = false } = {} ) {
		return {
			paused,
			matches: vi.fn( () => focusVisible ),
			play: vi.fn( () => Promise.resolve() ),
			pause: vi.fn(),
			load: vi.fn(),
		} as unknown as HTMLVideoElement;
	}

	it.each( [
		[ 'pointerenter', 'mouse' ],
		[ 'pointerenter', 'pen' ],
	] )( 'plays on %s from a %s', ( type, pointerType ) => {
		const video = createVideo();
		handleLivePhotoEvent( video, type, pointerType );
		expect( video.play ).toHaveBeenCalled();
	} );

	it( 'rests on the poster when the pointer leaves', () => {
		const video = createVideo( { paused: false } );
		handleLivePhotoEvent( video, 'pointerleave', 'mouse' );
		expect( video.pause ).toHaveBeenCalled();
		expect( video.load ).toHaveBeenCalled();
	} );

	it.each( [ 'pointerenter', 'pointerleave' ] )(
		'ignores %s from a touch pointer',
		( type ) => {
			const video = createVideo();
			handleLivePhotoEvent( video, type, 'touch' );
			expect( video.play ).not.toHaveBeenCalled();
			expect( video.load ).not.toHaveBeenCalled();
		}
	);

	it( 'toggles on a tap', () => {
		const resting = createVideo( { paused: true } );
		handleLivePhotoEvent( resting, 'click', 'touch' );
		expect( resting.play ).toHaveBeenCalled();

		const playing = createVideo( { paused: false } );
		handleLivePhotoEvent( playing, 'click', 'touch' );
		expect( playing.load ).toHaveBeenCalled();
	} );

	it( 'ignores a mouse click, which already plays on hover', () => {
		const video = createVideo( { paused: false } );
		handleLivePhotoEvent( video, 'click', 'mouse' );
		expect( video.play ).not.toHaveBeenCalled();
		expect( video.load ).not.toHaveBeenCalled();
	} );

	it( 'plays on keyboard focus only', () => {
		const tapped = createVideo( { focusVisible: false } );
		handleLivePhotoEvent( tapped, 'focus' );
		expect( tapped.play ).not.toHaveBeenCalled();

		const tabbed = createVideo( { focusVisible: true } );
		handleLivePhotoEvent( tabbed, 'focus' );
		expect( tabbed.play ).toHaveBeenCalled();
	} );

	it( 'rests on blur', () => {
		const video = createVideo( { paused: false } );
		handleLivePhotoEvent( video, 'blur' );
		expect( video.load ).toHaveBeenCalled();
	} );

	describe( 'with reduced motion', () => {
		beforeEach( () => {
			vi.mocked( prefersReducedMotion ).mockReturnValue( true );
		} );

		it( 'does not play on hover or keyboard focus', () => {
			const video = createVideo( { focusVisible: true } );
			handleLivePhotoEvent( video, 'pointerenter', 'mouse' );
			handleLivePhotoEvent( video, 'focus' );
			expect( video.play ).not.toHaveBeenCalled();
		} );

		it.each( [ 'mouse', 'touch' ] )(
			'still plays when asked to with a %s',
			( pointerType ) => {
				const video = createVideo();
				handleLivePhotoEvent( video, 'click', pointerType );
				expect( video.play ).toHaveBeenCalled();
			}
		);
	} );
} );
