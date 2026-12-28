import { __experimentalUseSlot as useSlot } from '@wordpress/components';
import { focus } from '@wordpress/dom';
import { useLayoutEffect, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { ALL_NOTES_SIDEBAR } from '../constants';
import {
	CanvasMargin,
	COMPACT_TIER,
	FULL_TIER,
} from '../../visual-editor/canvas-margin';

export const DISPLAY_MODES = [ 'full', 'minimized', 'hidden' ] as const;

export type NotesDisplayMode = ( typeof DISPLAY_MODES )[ number ];

export type CanvasMarginRoom = 'full' | 'compact' | 'none';

export const NEXT_DISPLAY_MODE: Record< NotesDisplayMode, NotesDisplayMode > = {
	hidden: 'minimized',
	minimized: 'full',
	full: 'hidden',
};

export function getDisplayModeMessage( mode: NotesDisplayMode ): string {
	switch ( mode ) {
		case 'full':
			return __( 'Notes expanded.' );
		case 'minimized':
			return __( 'Notes minimized.' );
		case 'hidden':
			return __( 'Notes hidden.' );
	}
}

export function getEffectiveDisplayMode(
	mode: unknown,
	canExpand: boolean
): NotesDisplayMode {
	const normalized: NotesDisplayMode = DISPLAY_MODES.includes(
		mode as NotesDisplayMode
	)
		? ( mode as NotesDisplayMode )
		: 'full';
	return normalized === 'full' && ! canExpand ? 'minimized' : normalized;
}

const CANVAS_MARGIN_SLOT_SELECTOR = '.editor-visual-editor__canvas-margin';

function getCanvasMarginSlot( slot?: HTMLElement | null ): HTMLElement | null {
	return (
		slot ??
		document.querySelector< HTMLElement >( CANVAS_MARGIN_SLOT_SELECTOR )
	);
}

/**
 * Measures the room the canvas currently has for the floating notes margin.
 *
 * @param slot CanvasMargin slot DOM node, if available.
 */
export function readCanvasMarginRoom(
	slot?: HTMLElement | null
): CanvasMarginRoom {
	const resolvedSlot = getCanvasMarginSlot( slot );
	if ( resolvedSlot ) {
		// Safari < 17.4 lacks `checkVisibility`.
		if ( resolvedSlot.checkVisibility?.() === false ) {
			return 'none';
		}
		// The slot's parent is the box its container queries measure.
		const width = resolvedSlot.parentElement?.clientWidth ?? 0;
		if ( width >= FULL_TIER.minCanvasWidth ) {
			return 'full';
		}
		return width >= COMPACT_TIER.minCanvasWidth ? 'compact' : 'none';
	}

	const canvasIframe = document.querySelector< HTMLIFrameElement >(
		'iframe[name="editor-canvas"]'
	);
	const width =
		canvasIframe?.parentElement?.clientWidth ??
		canvasIframe?.clientWidth ??
		window.innerWidth;
	if ( width >= FULL_TIER.minCanvasWidth ) {
		return 'full';
	}
	return width >= COMPACT_TIER.minCanvasWidth ? 'compact' : 'none';
}

/**
 * Returns the room the canvas has for the notes margin, following the canvas
 * width. It's meant for UI that mounts briefly, like a menu or palette.
 */
export function useCanvasMarginRoom(): CanvasMarginRoom {
	const { ref } = useSlot( CanvasMargin.name );
	const [ room, setRoom ] = useState< CanvasMarginRoom >( 'full' );

	useLayoutEffect( () => {
		const slot = getCanvasMarginSlot( ref?.current );
		// The canvas iframe resizes with its box, whether the window or a
		// sidebar moves it.
		const view = (
			slot?.parentElement?.querySelector< HTMLIFrameElement >(
				'iframe[name="editor-canvas"]'
			) ??
			document.querySelector< HTMLIFrameElement >(
				'iframe[name="editor-canvas"]'
			)
		)?.contentWindow;
		function update() {
			setRoom( readCanvasMarginRoom( slot ) );
		}
		update();
		view?.addEventListener( 'resize', update );
		return () => view?.removeEventListener( 'resize', update );
	}, [ ref ] );

	return room;
}

export function getNotesDisplayCapabilities( {
	isLargeViewport,
	isZoomedOut,
	isDevicePreview,
	room,
}: {
	isLargeViewport: boolean;
	isZoomedOut: boolean;
	isDevicePreview: boolean;
	room: CanvasMarginRoom;
} ) {
	const canMinimize =
		isLargeViewport &&
		! isZoomedOut &&
		! isDevicePreview &&
		room !== 'none';
	const canExpand = canMinimize && room === 'full';
	return { canExpand, canMinimize };
}

function isElementFocusable(
	element: HTMLElement | null | undefined
): boolean {
	if ( ! element || ! element.isConnected ) {
		return false;
	}
	if ( element.checkVisibility?.() === false ) {
		return false;
	}
	if ( element.isContentEditable || element.tabIndex >= 0 ) {
		return true;
	}
	if ( element.hasAttribute( 'tabindex' ) ) {
		return true;
	}
	const parent = element.parentElement ?? element.ownerDocument;
	return focus.focusable.find( parent ).includes( element );
}

/**
 * Moves focus into the "All notes" sidebar after commit so Command Palette
 * modal unmount focus return does not override it.
 *
 * @param attempt Retry counter while waiting for sidebar mount.
 */
export function focusAllNotesSidebar( attempt = 0 ) {
	window.requestAnimationFrame( () => {
		const sidebar = document.getElementById(
			ALL_NOTES_SIDEBAR.replace( '/', ':' )
		);
		if ( ! sidebar ) {
			if ( attempt < 3 ) {
				focusAllNotesSidebar( attempt + 1 );
			}
			return;
		}
		const regionFallback = isElementFocusable( sidebar )
			? sidebar
			: sidebar.closest< HTMLElement >(
					'[role="region"][tabindex], [tabindex="-1"]'
				);
		const target =
			focus.tabbable.find( sidebar )[ 0 ] ??
			regionFallback ??
			focus.focusable.find( sidebar )[ 0 ];
		target?.focus( { preventScroll: true } );
	} );
}

/**
 * Moves focus to the selected block in the editor canvas, or falls back to
 * a verified focusable element inside the canvas or editor content region.
 *
 * @param selectedBlockClientId Currently selected block client ID, if any.
 */
export function focusEditorCanvas( selectedBlockClientId?: string | null ) {
	const iframe = document.querySelector< HTMLIFrameElement >(
		'iframe[name="editor-canvas"]'
	);
	const canvasDoc = iframe?.contentDocument ?? document;
	const escapedId = selectedBlockClientId
		? selectedBlockClientId.replace( /["\\]/g, '\\$&' )
		: null;

	const selectedBlock = escapedId
		? canvasDoc.querySelector< HTMLElement >(
				`[data-block="${ escapedId }"]`
			)
		: null;
	if ( selectedBlock && isElementFocusable( selectedBlock ) ) {
		selectedBlock.focus( { preventScroll: true } );
		return;
	}
	const selectedBlockFocusable = selectedBlock
		? focus.focusable.find( selectedBlock )[ 0 ]
		: undefined;
	if ( selectedBlockFocusable ) {
		selectedBlockFocusable.focus( { preventScroll: true } );
		return;
	}

	const canvasContainer = iframe?.contentDocument
		? canvasDoc.body
		: document.querySelector< HTMLElement >( '.editor-visual-editor' );
	const writingFlow = canvasDoc.querySelector< HTMLElement >(
		'.block-editor-writing-flow'
	);
	const skeletonContent = document.querySelector< HTMLElement >(
		'.interface-interface-skeleton__content'
	);

	const target =
		( canvasContainer
			? focus.tabbable.find( canvasContainer )[ 0 ]
			: undefined ) ??
		( isElementFocusable( writingFlow ) ? writingFlow : undefined ) ??
		( skeletonContent
			? focus.tabbable.find( skeletonContent )[ 0 ]
			: undefined ) ??
		( canvasContainer
			? focus.focusable.find( canvasContainer )[ 0 ]
			: undefined );

	target?.focus( { preventScroll: true } );
}

/**
 * Preserves canvas focus when already safely on a block, and restores focus
 * to the canvas if closing or hiding notes leaves focus inside an exiting
 * surface, disconnected, hidden, or on `document.body`.
 *
 * @param root0                       Focus restoration options.
 * @param root0.selectedBlockClientId Currently selected block client ID, if any.
 * @param root0.closedAllNotes        Whether the "All notes" sidebar was closed.
 * @param root0.hidFloatingNotes      Whether floating notes were hidden.
 */
export function restoreFocusAfterNotesChange( {
	selectedBlockClientId,
	closedAllNotes = false,
	hidFloatingNotes = false,
}: {
	selectedBlockClientId?: string | null;
	closedAllNotes?: boolean;
	hidFloatingNotes?: boolean;
} ) {
	const allNotesElBefore = document.getElementById(
		ALL_NOTES_SIDEBAR.replace( '/', ':' )
	);
	const floatingElBefore = document.querySelector(
		'.editor-collab-sidebar-overlay'
	);
	const ownerDoc =
		allNotesElBefore?.ownerDocument ??
		floatingElBefore?.ownerDocument ??
		document.body.ownerDocument;
	const activeBefore = ownerDoc.activeElement;
	const wasInAllNotes = !! allNotesElBefore?.contains( activeBefore );
	const wasInFloatingNotes = !! floatingElBefore?.contains( activeBefore );

	window.requestAnimationFrame( () => {
		const activeEl = ownerDoc.activeElement;
		const iframe = ownerDoc.querySelector< HTMLIFrameElement >(
			'iframe[name="editor-canvas"]'
		);
		const canvasDoc = iframe?.contentDocument;

		const isFocusInCanvas = !! (
			iframe &&
			activeEl === iframe &&
			canvasDoc?.activeElement &&
			canvasDoc.activeElement !== canvasDoc.body
		);
		if ( isFocusInCanvas ) {
			return;
		}

		const allNotesEl = ownerDoc.getElementById(
			ALL_NOTES_SIDEBAR.replace( '/', ':' )
		);
		const floatingEl = ownerDoc.querySelector(
			'.editor-collab-sidebar-overlay'
		);

		const isFocusLost =
			! activeEl ||
			activeEl === ownerDoc.body ||
			! activeEl.isConnected ||
			( activeEl as HTMLElement ).checkVisibility?.() === false ||
			( activeEl === iframe &&
				canvasDoc?.activeElement === canvasDoc?.body );

		const isFocusInClosingAllNotes =
			closedAllNotes &&
			( wasInAllNotes || !! allNotesEl?.contains( activeEl ) );

		const isFocusInHiddenFloatingNotes =
			hidFloatingNotes &&
			( wasInFloatingNotes || !! floatingEl?.contains( activeEl ) );

		if (
			isFocusLost ||
			isFocusInClosingAllNotes ||
			isFocusInHiddenFloatingNotes
		) {
			focusEditorCanvas( selectedBlockClientId );
		}
	} );
}
