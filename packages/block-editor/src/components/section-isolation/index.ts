import { useDispatch, useRegistry, useSelect } from '@wordpress/data';
import { useEffect, useLayoutEffect, useRef } from '@wordpress/element';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';

/*
 * The journey between editing a page's own content and editing one of the
 * global elements it renders runs through four phases, kept in the store
 * (`getSectionIsolationPhase`) so the whole editor follows them:
 *
 * - `idle`: the page, as normal.
 * - `recede`: the local content is withdrawing, still holding its space so the
 *   global element does not move yet.
 * - `isolated`: the local content is out of the layout and the global element
 *   sits alone with clearance around it.
 * - `return`: the clearance is closing and the local content returning.
 */

/**
 * Marks the element being isolated for as long as the journey lasts.
 *
 * The store forgets which section was isolated the moment the user leaves it,
 * and the block's own classes go with that — but the journey back still has a
 * whole beat to run, during which the element must keep painting the page's
 * colour over a canvas that has not finished turning back into the page. React
 * does not own this attribute, so a re-render leaves it in place.
 */
const SUBJECT_ATTRIBUTE = 'data-section-isolation-subject';

/** Ref to the element the canvas lays its blocks out in. */
type CanvasRootRef = { current: HTMLElement | null };

/*
 * Fallbacks for the tunables below. The canvas stylesheet sets all of them as
 * custom properties, which is where they are meant to be read and adjusted;
 * these values only matter if that stylesheet is missing.
 */
const DEFAULTS = {
	recedeDuration: 300,
	travelDuration: 400,
	travelEasing: 'cubic-bezier(0.25, 0, 0, 1)',
	returnDelay: 200,
};

/**
 * Reads a duration custom property in milliseconds.
 *
 * @param styles   Computed styles of the root container.
 * @param property Custom property name.
 * @param fallback Value to use when the property is absent or unparseable.
 * @return The duration in milliseconds.
 */
function readDuration(
	styles: CSSStyleDeclaration,
	property: string,
	fallback: number
) {
	const raw = styles.getPropertyValue( property ).trim();
	const value = parseFloat( raw );

	if ( ! raw || Number.isNaN( value ) ) {
		return fallback;
	}

	// A bare number or a value in seconds both mean seconds, as in CSS.
	return raw.endsWith( 'ms' ) ? value : value * 1000;
}

/**
 * Reads the choreography's tunables off the root container, so every duration,
 * easing and measurement can be adjusted live in the browser's inspector
 * without rebuilding.
 *
 * @param root The canvas root container.
 * @return The resolved tunables.
 */
function readTunables( root: HTMLElement ) {
	const styles = root.ownerDocument.defaultView?.getComputedStyle( root );

	if ( ! styles ) {
		return DEFAULTS;
	}

	return {
		recedeDuration: readDuration(
			styles,
			'--wp-isolation-recede-duration',
			DEFAULTS.recedeDuration
		),
		travelDuration: readDuration(
			styles,
			'--wp-isolation-travel-duration',
			DEFAULTS.travelDuration
		),
		travelEasing:
			styles.getPropertyValue( '--wp-isolation-travel-easing' ).trim() ||
			DEFAULTS.travelEasing,
		returnDelay: readDuration(
			styles,
			'--wp-isolation-return-delay',
			DEFAULTS.returnDelay
		),
	};
}

/**
 * Choreographs the move between editing a page's own content and editing one of
 * the global elements it renders — a header, a footer.
 *
 * The two are the same canvas and the same DOM, so the move can be continuous
 * rather than a cut to a second editor. Entering, the local content withdraws
 * first and only then does clearance open around the global element, which
 * comes to rest in the middle of the view. Leaving runs it backwards.
 *
 * The element is never scaled. Stepping back from the page is expressed as
 * space around the element rather than a smaller element, so what the user
 * edits stays at its true size — which is what lets the clearance hold resize
 * handles, and anything else the isolated state needs to say.
 *
 * That has a consequence worth knowing: clearance narrows the element, so its
 * contents reflow. The width therefore changes as layout, animated by the
 * editor's clearance, not here, since no transform can change a layout width
 * without scaling it. This only carries the element vertically.
 *
 * The phase is kept in the store, not in classes written straight to the DOM:
 * changing what is editable re-renders every block, which would wipe them,
 * and the editor around the canvas follows the same phase.
 *
 * @param rootRef Ref to the element the canvas lays its blocks out in.
 * @return Flags describing the canvas's current phase.
 */
export default function useSectionIsolation( rootRef: CanvasRootRef ) {
	const isolatedClientId = useSelect( ( select ) => {
		// Only a global element is isolated; a local section is edited inline.
		const { getIsolatedSection } = unlock( select( blockEditorStore ) );
		return getIsolatedSection();
	}, [] );

	/*
	 * The phase lives in the store rather than in this hook, so the editor
	 * around the canvas — its backdrop, its clearance, the bar above the
	 * element — follows the same clock instead of keeping its own copy of
	 * these timings.
	 */
	const phase = useSelect(
		( select ) =>
			unlock( select( blockEditorStore ) ).getSectionIsolationPhase(),
		[]
	);
	const { setSectionIsolationPhase: setPhase } = unlock(
		useDispatch( blockEditorStore )
	);

	// The section the canvas is showing as isolated, which is what says whether
	// the next change is an arrival or a departure.
	const isolatedRef = useRef< string | undefined >( undefined );

	// The section the journey concerns, which outlives the store's own state
	// because leaving still has to measure the element it is leaving.
	const subjectRef = useRef< string | undefined >( undefined );

	// The element carrying the subject attribute, so it can be unmarked.
	const subjectElementRef = useRef< HTMLElement | null >( null );

	// Where the element appeared just before the layout changed under it, which
	// is where the next beat has to start from to feel continuous.
	const fromTopRef = useRef< number | null >( null );

	// Pending timers, cleared whenever a new change interrupts the journey.
	const timersRef = useRef< number[] >( [] );

	/*
	 * Where the element was painted the instant before it was left, which is
	 * where the journey home starts. It cannot be measured once the change
	 * has rendered: the same commit changes the canvas around the element —
	 * it stops centring it, for one — so by then the element has already
	 * moved. And the position recorded when it came to rest is stale, since
	 * the clearance opens after that and moves it within the canvas. The
	 * store's own subscribers run as the change is made, before anything
	 * renders, so this one sees the layout the user was looking at,
	 * including a travel still under way.
	 */
	const registry = useRegistry();
	const leavingFromRef = useRef< number | null >( null );
	useEffect( () => {
		const getIsolated = () =>
			unlock( registry.select( blockEditorStore ) ).getIsolatedSection();
		let last = getIsolated();
		return registry.subscribe( () => {
			const next = getIsolated();
			if ( last && next !== last ) {
				const element = rootRef.current?.querySelector< HTMLElement >(
					`[data-block="${ last }"]`
				);
				leavingFromRef.current =
					element?.getBoundingClientRect().top ?? null;
			}
			last = next;
		}, blockEditorStore );
	}, [ registry, rootRef ] );

	useLayoutEffect( () => {
		const root = rootRef.current;

		if ( ! root || isolatedRef.current === isolatedClientId ) {
			return;
		}

		const previous = isolatedRef.current;
		isolatedRef.current = isolatedClientId;
		subjectRef.current = isolatedClientId ?? previous;

		const view = root.ownerDocument.defaultView;
		timersRef.current.forEach( ( id ) => view?.clearTimeout( id ) );
		timersRef.current = [];

		const after = ( delay: number, callback: () => void ) => {
			if ( ! delay || ! view ) {
				callback();
				return;
			}
			timersRef.current.push(
				view.setTimeout( callback, delay ) as unknown as number
			);
		};

		const tunables = readTunables( root );
		const prefersReducedMotion = !! view?.matchMedia(
			'( prefers-reduced-motion: reduce )'
		).matches;
		const recedeDuration = prefersReducedMotion
			? 0
			: tunables.recedeDuration;
		const travelDuration = prefersReducedMotion
			? 0
			: tunables.travelDuration;

		if ( isolatedClientId ) {
			/*
			 * The page's own background, before the canvas turns white under
			 * it. A global element is usually transparent and sits on the
			 * page's colour, so against the editor's white it would have no
			 * fill of its own and nothing but the elevation to separate it.
			 * Carrying the colour across keeps it a slice of the real page.
			 */
			root.style.setProperty(
				'--wp-isolation-page-background',
				view
					? view.getComputedStyle( root.ownerDocument.body )
							.backgroundColor
					: 'transparent'
			);

			/*
			 * Every surface starts changing now, at the first beat, so the
			 * element has to paint that colour itself from now on too: it is
			 * usually transparent, showing the body behind it, and the body is
			 * about to turn white.
			 */
			subjectElementRef.current?.removeAttribute( SUBJECT_ATTRIBUTE );
			subjectElementRef.current = root.querySelector< HTMLElement >(
				`[data-block="${ isolatedClientId }"]`
			);
			subjectElementRef.current?.setAttribute( SUBJECT_ATTRIBUTE, '' );

			// First beat: the local content withdraws while the global element
			// stays exactly where the user left it.
			setPhase( 'recede' );

			after( recedeDuration, () => {
				const target = root.querySelector< HTMLElement >(
					`[data-block="${ isolatedClientId }"]`
				);

				// Measured before the withdrawn content leaves the layout, so
				// the next beat knows where the element is travelling from.
				fromTopRef.current =
					target?.getBoundingClientRect().top ?? null;
				setPhase( 'isolated' );
			} );
			return;
		}

		if ( previous ) {
			fromTopRef.current = leavingFromRef.current;
			leavingFromRef.current = null;
			setPhase( 'return' );
			after( travelDuration + tunables.returnDelay + recedeDuration, () =>
				setPhase( 'idle' )
			);
		}
	}, [ isolatedClientId, rootRef ] );

	// The layout has changed by the time this runs, and nothing has been
	// painted yet, so this is where the element is put back where it was and
	// then carried to where it belongs.
	useLayoutEffect( () => {
		const root = rootRef.current;

		if ( ! root ) {
			return;
		}

		if ( phase === 'idle' ) {
			// Nothing of the journey outlasts it.
			root.style.removeProperty( '--wp-isolation-page-background' );

			/*
			 * A travel normally finishes long before the journey ends, but not
			 * in a background tab, where animations stall until the tab is
			 * shown again. One left running would put the next arrival's
			 * starting point wherever it happened to stall.
			 */
			root.getAnimations?.().forEach( ( animation ) => {
				if ( ! ( 'transitionProperty' in animation ) ) {
					animation.cancel();
				}
			} );
			subjectElementRef.current?.removeAttribute( SUBJECT_ATTRIBUTE );
			subjectElementRef.current = null;
			return;
		}

		const from = fromTopRef.current;

		if ( from === null || ( phase !== 'isolated' && phase !== 'return' ) ) {
			return;
		}

		const view = root.ownerDocument.defaultView;
		const tunables = readTunables( root );
		const duration = view?.matchMedia(
			'( prefers-reduced-motion: reduce )'
		).matches
			? 0
			: tunables.travelDuration;

		const target = root.querySelector< HTMLElement >(
			`[data-block="${ subjectRef.current }"]`
		);

		if ( ! target ) {
			return;
		}

		/*
		 * A journey cut short — Done pressed while the element is still on its
		 * way in — leaves the previous travel running. Measuring through it
		 * would count its offset twice and fling the element past its place,
		 * so it is stopped before anything is measured.
		 */
		root.getAnimations?.().forEach( ( animation ) => {
			if ( ! ( 'transitionProperty' in animation ) ) {
				animation.cancel();
			}
		} );

		if ( phase === 'return' ) {
			// The clearance is already closing under its own transition. All
			// that is left is to carry the element from where it was resting
			// back onto the line it occupies in the page.
			const settled = target.getBoundingClientRect().top;
			animate( root, from - settled, duration, tunables.travelEasing );
			fromTopRef.current = null;
			return;
		}

		/*
		 * Nothing places the element: the canvas is a flex container that
		 * centres whatever it holds, and with the local content out of the
		 * layout that is the global element alone. All this has to do is carry
		 * it there from where it was, and the canvas keeps it centred by
		 * itself afterwards — through a handle drag, a reflow, a window
		 * resize, none of which this has to hear about.
		 */
		const settled = target.getBoundingClientRect().top;
		animate( root, from - settled, duration, tunables.travelEasing );
		fromTopRef.current = null;
	}, [ phase, rootRef ] );

	return {
		isSectionIsolationActive: phase !== 'idle',
		isIsolatingSection: phase === 'isolated',
		isSectionIsolationReturning: phase === 'return',
	};
}

/**
 * Holds the canvas at an offset and lets it settle back to nothing, which is
 * what makes the element look like it stayed put while the layout moved under
 * it. Only the vertical is carried this way; the width is a layout change, and
 * animating it is what keeps the element at its true size.
 *
 * @param root     The canvas root container.
 * @param offset   How far to hold it, in pixels.
 * @param duration Duration in milliseconds.
 * @param easing   Easing function.
 */
function animate(
	root: HTMLElement,
	offset: number,
	duration: number,
	easing: string
) {
	if ( ! duration || ! root.animate || ! offset ) {
		return;
	}

	root.animate(
		[ { transform: `translateY(${ offset }px)` }, { transform: 'none' } ],
		{ duration, easing }
	);
}
