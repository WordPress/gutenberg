import { getElement, store } from '@wordpress/interactivity';
import { prefersReducedMotion } from '../utils/reduced-motion';
import { handleLivePhotoEvent } from './live-photo';

store(
	'core/video',
	{
		callbacks: {
			stopAutoplay() {
				if ( ! prefersReducedMotion() ) {
					return;
				}

				// The video is saved with `autoplay`, so it is stopped here
				// rather than never started. Clearing the attribute as well
				// keeps it from playing again if the source reloads.
				const { ref } = getElement();
				( ref as HTMLVideoElement ).autoplay = false;
				( ref as HTMLVideoElement ).pause();
			},
		},
		actions: {
			/*
			 * Attached at render time, and only to Live photos (see
			 * render_block_core_video), so an ordinary video never gets it.
			 */
			handleLivePhoto( event: Event & { pointerType?: string } ) {
				const { ref } = getElement();
				if ( ref ) {
					handleLivePhotoEvent(
						ref as HTMLVideoElement,
						event.type,
						event.pointerType
					);
				}
			},
		},
	},
	{ lock: true }
);
