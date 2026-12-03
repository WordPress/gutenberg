import { useSelect, useRegistry } from '@wordpress/data';
import { useEffect } from '@wordpress/element';
import { store as blockEditorStore } from '../../store';
import {
	useBlockEditContext,
	blockEditingModeKey,
} from '../block-edit/context';
import type { BlockEditingMode } from './types';

export type { BlockEditingMode };

/**
 * Allows a block to restrict the user interface that is displayed for editing
 * that block and its inner blocks.
 *
 * @example
 * ```js
 * function MyBlock( { attributes, setAttributes } ) {
 *     useBlockEditingMode( 'disabled' );
 *     return <div { ...useBlockProps() }></div>;
 * }
 * ```
 *
 * `mode` can be one of four options:
 *
 * - `'disabled'`: Prevents editing the block entirely, i.e. it cannot be
 *   selected. The mode is inherited by inner blocks.
 * - `'unselectable'`: Prevents selecting this block only. Inner blocks keep
 *   their own mode and stay editable. The wrapper is not inert.
 * - `'contentOnly'`: Hides all non-content UI, e.g. auxiliary controls in the
 *   toolbar, the block movers, block settings.
 * - `'default'`: Allows editing the block as normal.
 *
 * An explicit 'disabled' mode is inherited by inner blocks unless they have
 * their own mode. Setting a block to 'unselectable' leaves its inner blocks editable.
 *
 * If called outside of a block context, the mode is applied to all blocks.
 *
 * @param {?BlockEditingMode} mode The editing mode to apply. If undefined, the
 *                                 current editing mode is not changed.
 *
 * @return {BlockEditingMode} The current editing mode.
 */
export function useBlockEditingMode( mode?: BlockEditingMode | null ) {
	const context = useBlockEditContext();
	const { clientId = '' } = context;
	const registry = useRegistry();
	const globalBlockEditingMode = useSelect(
		( select ) =>
			// Avoid adding the subscription if not needed!
			clientId ? null : select( blockEditorStore ).getBlockEditingMode(),
		[ clientId ]
	);
	useEffect( () => {
		if ( ! mode ) {
			return;
		}

		const {
			setBlockEditingMode,
			unsetBlockEditingMode,
			__unstableMarkNextChangeAsNotPersistent,
		} = registry.dispatch( blockEditorStore );

		__unstableMarkNextChangeAsNotPersistent();
		setBlockEditingMode( clientId, mode );

		return () => {
			__unstableMarkNextChangeAsNotPersistent();
			unsetBlockEditingMode( clientId );
		};
	}, [ registry, clientId, mode ] );
	return clientId ? context[ blockEditingModeKey ] : globalBlockEditingMode;
}
