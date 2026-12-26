import { prefersReducedMotion } from '../utils/reduced-motion';

/**
 * Video block attributes that decide how a video plays.
 */
type PlaybackAttributes = {
	controls?: boolean;
	loop?: boolean;
	autoplay?: boolean;
	muted?: boolean;
	playsInline?: boolean;
};

/**
 * The playback attributes of a Live photo: a muted, looping, inline video with
 * no controls that does *not* autoplay.
 */
export const LIVE_PHOTO_ATTRIBUTES = {
	controls: false,
	loop: true,
	autoplay: false,
	muted: true,
	playsInline: true,
} as const;

/**
 * Whether a set of Video block attributes describes a Live photo.
 *
 * A HEIC/HEIF image sequence (an Apple Live Photo or Android burst) uploaded
 * through the editor is converted to a video and presented with
 * LIVE_PHOTO_ATTRIBUTES, so it rests on its still frame and plays only while
 * pointed at, focused, or tapped. The absence of autoplay is what makes it
 * look like a photo rather than an animation.
 *
 * @param attributes Video block attributes.
 * @return Whether the attributes describe a Live photo.
 */
export function isLivePhoto( attributes: PlaybackAttributes = {} ): boolean {
	const { controls, loop, autoplay, muted, playsInline } = attributes;
	return ! controls && !! loop && ! autoplay && !! muted && !! playsInline;
}

/**
 * Plays or rests a Live photo in response to a pointer, focus, or click event.
 *
 * It plays while pointed at or focused by keyboard, and rests on its still
 * frame otherwise. A touch screen has no hover, since a tap enters and leaves
 * in one gesture, so there a tap toggles the motion instead. With reduced
 * motion nothing plays until asked to, so any click or tap toggles it.
 *
 * Shared by the editor and the front-end view module so both behave alike.
 *
 * @param video       The Live photo.
 * @param type        Event type.
 * @param pointerType Pointer type, for the events that carry one.
 */
export function handleLivePhotoEvent(
	video: HTMLVideoElement,
	type: string,
	pointerType?: string
): void {
	const isTouch = pointerType === 'touch';
	const isReducedMotion = prefersReducedMotion();
	let shouldPlay: boolean;

	if ( type === 'click' && ( isTouch || isReducedMotion ) ) {
		shouldPlay = video.paused;
	} else if ( type === 'pointerenter' && ! isTouch && ! isReducedMotion ) {
		shouldPlay = true;
	} else if (
		type === 'focus' &&
		! isReducedMotion &&
		// A tap focuses the video too; only keyboard focus plays it.
		video.matches( ':focus-visible' )
	) {
		shouldPlay = true;
	} else if ( type === 'blur' || ( type === 'pointerleave' && ! isTouch ) ) {
		shouldPlay = false;
	} else {
		return;
	}

	if ( shouldPlay ) {
		// Browsers allow muted videos to be played programmatically.
		video.play().catch( () => {} );
	} else {
		/*
		 * Reloading, where rewinding would show the first frame, brings back
		 * the poster, which may be a frame picked from the middle of the
		 * motion.
		 */
		video.pause();
		video.load();
	}
}
