import clsx from 'clsx';
import { useDispatch } from '@wordpress/data';
import { useEffect, useRef } from '@wordpress/element';
import { useShortcut } from '@wordpress/keyboard-shortcuts';
import { PrivateBlockPopover } from '../block-popover';
import { useBlockElement } from '../block-list/use-block-props/use-block-refs';
import {
	getBlockClientId,
	getOutermostRotatedAncestorBlock,
} from '../../utils/dom';
import useBlockToolbarPopoverProps from './use-block-toolbar-popover-props';
import useSelectedBlockToolProps from './use-selected-block-tool-props';
import { store as blockEditorStore } from '../../store';
import { PrivateBlockToolbar } from '../block-toolbar';
import type { BlockToolbarPopoverProps } from './types';

export default function BlockToolbarPopover( {
	clientId,
	isTyping,
	focusOnMount,
	onFocusOutside,
	__unstableContentRef,
}: BlockToolbarPopoverProps ) {
	const { capturingClientId, isInsertionPointVisible, lastClientId } =
		useSelectedBlockToolProps( clientId );

	// Stores the active toolbar item index so the block toolbar can return focus
	// to it when re-mounting.
	const initialToolbarItemIndexRef = useRef< number | undefined >(
		undefined
	);

	useEffect( () => {
		// Resets the index whenever the active block changes so this is not
		// persisted. See https://github.com/WordPress/gutenberg/pull/25760#issuecomment-717906169
		initialToolbarItemIndexRef.current = undefined;
	}, [ clientId ] );

	const { stopTyping } = useDispatch( blockEditorStore );
	const isToolbarForcedRef = useRef( false );

	useShortcut( 'core/block-editor/focus-toolbar', () => {
		isToolbarForcedRef.current = true;
		stopTyping();
	} );

	useEffect( () => {
		isToolbarForcedRef.current = false;
	} );

	// If the block has a parent with __experimentalCaptureToolbars enabled,
	// the toolbar should be positioned over the topmost capturing parent.
	const clientIdToPositionOver = capturingClientId || clientId;

	// A child's toolbar would cut across a rotated container, so it is lifted
	// above the container's top edge instead.
	const selectedElement = useBlockElement( clientId );
	const rotatedAncestorElement = selectedElement
		? getOutermostRotatedAncestorBlock( selectedElement )
		: undefined;
	const topEdgeClientId = rotatedAncestorElement
		? getBlockClientId( rotatedAncestorElement )
		: undefined;

	const toolbarRef = useRef< HTMLDivElement >( null );
	const popoverProps = useBlockToolbarPopoverProps( {
		contentElement: __unstableContentRef?.current,
		clientId: clientIdToPositionOver,
		toolbarRef,
	} );

	return (
		! isTyping && (
			<PrivateBlockPopover
				clientId={ clientIdToPositionOver }
				bottomClientId={ lastClientId }
				topEdgeClientId={ topEdgeClientId }
				className={ clsx( 'block-editor-block-list__block-popover', {
					'is-insertion-point-visible': isInsertionPointVisible,
				} ) }
				onFocusOutside={ onFocusOutside }
				resize={ false }
				{ ...popoverProps }
				__unstableContentRef={ __unstableContentRef }
			>
				<PrivateBlockToolbar
					// If the toolbar is being shown because of being forced
					// it should focus the toolbar right after the mount.
					focusOnMount={ focusOnMount || isToolbarForcedRef.current }
					__experimentalInitialIndex={
						initialToolbarItemIndexRef.current
					}
					__experimentalOnIndexChange={ ( index ) => {
						initialToolbarItemIndexRef.current = index;
					} }
					isFloating
					toolbarRef={ toolbarRef }
				/>
			</PrivateBlockPopover>
		)
	);
}
