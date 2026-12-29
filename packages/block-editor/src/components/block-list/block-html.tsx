import { useEffect, useMemo, useState } from '@wordpress/element';
import { useSelect, useDispatch } from '@wordpress/data';
import {
	getBlockAttributes,
	getBlockContent,
	getBlockType,
	getSaveContent,
	privateApis as blocksPrivateApis,
	validateBlock,
} from '@wordpress/blocks';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';
import { useNativeUndo } from '../../utils/native-undo';
import type { TreeBlock } from '../../store/types';

const { applyBuiltInValidationFixes } = unlock( blocksPrivateApis );

function BlockHTML( { clientId }: { clientId: string } ) {
	const [ html, setHtml ] = useState( '' );
	const nativeUndoRef = useNativeUndo();
	const block = useSelect(
		// The HTML editor only renders for an existing block.
		( select ) =>
			select( blockEditorStore ).getBlock( clientId ) as TreeBlock,
		[ clientId ]
	);
	const { toggleBlockMode, updateBlock } = useDispatch( blockEditorStore );

	// Derive block content as a primitive string so the effect only fires
	// when the serialized content genuinely changes, not when the block
	// object reference changes (which happens on every RESET_BLOCKS during
	// RTC sync, even for unchanged blocks).
	const blockContent = useMemo(
		() => ( block ? getBlockContent( block ) : '' ),
		[ block ]
	);

	const onChange = () => {
		// Blur fires whether or not anything was typed, so an untouched visit
		// would otherwise rewrite the block and mark the post dirty.
		if ( html === blockContent ) {
			return;
		}

		const blockType = getBlockType( block.name );

		if ( ! blockType ) {
			return;
		}

		const attributes = getBlockAttributes(
			blockType,
			html,
			block.attributes
		);

		// If html is empty  we reset the block to the default HTML and mark it as valid to avoid triggering an error
		const content = html ? html : getSaveContent( blockType, attributes );

		const updatedBlock = {
			...block,
			attributes,
			originalContent: content,
		};
		const [ isValid ] = html ? validateBlock( updatedBlock ) : [ true ];

		// `getBlockAttributes` only sources what the save output declares,
		// so recover hand-typed `id`/`class`/`aria-label` for invalid blocks.
		const fixedBlock = isValid
			? updatedBlock
			: applyBuiltInValidationFixes( updatedBlock, blockType );

		// `updateBlock` merges attributes, so one the fixes dropped — an `id`,
		// `class` or `aria-label` deleted by hand — only clears if it is sent
		// explicitly as `undefined`.
		const nextAttributes = { ...fixedBlock.attributes };
		for ( const key of Object.keys( attributes ) ) {
			if ( ! ( key in nextAttributes ) ) {
				nextAttributes[ key ] = undefined;
			}
		}

		const nextIsValid = isValid || validateBlock( fixedBlock )[ 0 ];

		updateBlock( clientId, {
			attributes: nextAttributes,
			originalContent: content,
			isValid: nextIsValid,
		} );

		// An invalid block can't be edited as HTML, so it returns to the
		// visual mode.
		if ( ! nextIsValid ) {
			toggleBlockMode( clientId );
		}

		// Ensure the state is updated if we reset so it displays the default content.
		if ( ! html ) {
			setHtml( content );
		}
	};

	useEffect( () => {
		setHtml( blockContent );
	}, [ blockContent ] );

	return (
		<textarea
			className="block-editor-block-list__block-html-textarea"
			value={ html }
			onBlur={ onChange }
			onChange={ ( event ) => setHtml( event.target.value ) }
			// The edits are local state until committed on blur, so undo
			// and redo must remain the browser's own within the field.
			ref={ nativeUndoRef }
		/>
	);
}

export default BlockHTML;
