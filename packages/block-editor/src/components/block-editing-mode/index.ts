import { useSelect, useRegistry } from '@wordpress/data';
import { useEffect } from '@wordpress/element';
import { store as blockEditorStore } from '../../store';
import {
	useBlockEditContext,
	blockEditingModeKey,
} from '../block-edit/context';
import type { BlockEditingMode, BlockEditingModeOptions } from './types';

export type { BlockEditingMode, BlockEditingModeOptions };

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
 * `mode` can be one of three options:
 *
 * - `'disabled'`: Prevents editing the block entirely, i.e. it cannot be
 *   selected.
 * - `'contentOnly'`: Hides all non-content UI, e.g. auxiliary controls in the
 *   toolbar, the block movers, block settings.
 * - `'default'`: Allows editing the block as normal.
 *
 * By default, `disabled` is inherited by inner blocks unless they have their own mode. Pass `{ inherited: false }` to disable only the block itself. The other modes are not inherited.
 *
 * Outside a block context, the mode is set on the editor root and follows the same inheritance rules.
 *
 * @param {?BlockEditingMode}       mode              The editing mode to apply. If undefined, the current mode is not changed.
 * @param {BlockEditingModeOptions} options           Editing mode options.
 * @param {boolean}                 options.inherited Whether disabled mode is inherited. Defaults to true.
 *
 * @return {BlockEditingMode} The current editing mode.
 */
export function useBlockEditingMode(
	mode?: BlockEditingMode | null,
	{ inherited }: BlockEditingModeOptions = {}
) {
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
		setBlockEditingMode( clientId, mode, { inherited } );

		return () => {
			__unstableMarkNextChangeAsNotPersistent();
			unsetBlockEditingMode( clientId );
		};
	}, [ registry, clientId, mode, inherited ] );
	return clientId ? context[ blockEditingModeKey ] : globalBlockEditingMode;
}
