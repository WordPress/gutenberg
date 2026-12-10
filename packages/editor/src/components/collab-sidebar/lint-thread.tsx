import clsx from 'clsx';
import { useEffect, useRef } from '@wordpress/element';
import type { KeyboardEvent, MouseEvent } from 'react';
import { Button as WCButton } from '@wordpress/components';
import { useDebounce } from '@wordpress/compose';
import { __, sprintf } from '@wordpress/i18n';
import { useDispatch } from '@wordpress/data';
import { withIgnoreIMEEvents } from '@wordpress/keycodes';
import {
	store as blockEditorStore,
	privateApis as blockEditorPrivateApis,
} from '@wordpress/block-editor';
import { FloatingContainer } from './floating-container';
import type { FloatingBoardProps } from './types';
import { LintCard } from '../document-annotations';
import type { LintItem } from '../document-annotations';
import { unlock } from '../../lock-unlock';

const { useBlockElement } = unlock( blockEditorPrivateApis );

// A lint finding rendered as a thread, sharing the note thread's canvas chrome
// (floating card, block highlight, keyboard navigation). Lint items are
// derived from the block tree rather than backed by comments, so this is a
// read-only surface: selecting it focuses the offending block instead of
// expanding a discussion.
export function LintThread( {
	item,
	isSelected,
	floating,
	onKeyDown,
}: {
	item: LintItem;
	isSelected: boolean;
	floating?: FloatingBoardProps;
	onKeyDown: ( event: KeyboardEvent ) => void;
} ) {
	const isFloating = !! floating;
	const { selectBlock, toggleBlockHighlight } =
		useDispatch( blockEditorStore );
	const relatedBlockElement = useBlockElement( item.blockClientId );
	const debouncedToggleBlockHighlight = useDebounce(
		toggleBlockHighlight,
		50
	);
	const floatingRef = useRef< HTMLDivElement >( null );

	const registerThread = floating?.registerThread;
	const unregisterThread = floating?.unregisterThread;

	// Register the block + floating elements with the board so the card floats
	// aligned to its block, exactly like a note thread.
	useEffect( () => {
		const floatingEl = floatingRef.current;
		if ( floatingEl && registerThread ) {
			registerThread( item.id, relatedBlockElement, floatingEl );
		}
		return () => unregisterThread?.( item.id );
	}, [ relatedBlockElement, item.id, registerThread, unregisterThread ] );

	function selectRelatedBlock() {
		if ( ! item.blockClientId ) {
			return;
		}
		// Pass `null` as the second parameter to prevent focusing the block.
		selectBlock( item.blockClientId, null );
		// Discard a hover toggle still in flight so it can't undo this.
		debouncedToggleBlockHighlight.cancel();
		toggleBlockHighlight( item.blockClientId, true );
	}

	return (
		<FloatingContainer
			floating={
				isFloating ? { y: floating.y, ref: floatingRef } : undefined
			}
			className={ clsx( 'editor-collab-sidebar-panel__thread', {
				'is-selected': isSelected,
			} ) }
			id={ `note-thread-${ item.id }` }
			gap="md"
			onClick={ selectRelatedBlock }
			onMouseEnter={ () =>
				debouncedToggleBlockHighlight( item.blockClientId, true )
			}
			onMouseLeave={ () =>
				debouncedToggleBlockHighlight( item.blockClientId, false )
			}
			onKeyDown={ withIgnoreIMEEvents( onKeyDown ) }
			tabIndex={ 0 }
			role="treeitem"
			aria-label={ sprintf(
				// translators: %s: lint suggestion text.
				__( 'Suggestion: %s' ),
				item.body
			) }
		>
			<LintCard item={ item } />
			{ !! item.blockClientId && (
				<WCButton
					className="editor-collab-sidebar-panel__skip-to-block"
					variant="secondary"
					size="compact"
					onClick={ ( event: MouseEvent ) => {
						event.stopPropagation();
						relatedBlockElement?.focus();
					} }
				>
					{ __( 'Back to block' ) }
				</WCButton>
			) }
		</FloatingContainer>
	);
}
