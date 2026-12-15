import { v4 as createId } from 'uuid';
import { __ } from '@wordpress/i18n';
import { formatListNumbered as icon } from '@wordpress/icons';
import { insertObject } from '@wordpress/rich-text';
import {
	RichTextToolbarButton,
	store as blockEditorStore,
	privateApis,
} from '@wordpress/block-editor';
import { useSelect, useDispatch, useRegistry } from '@wordpress/data';
import { store as coreDataStore } from '@wordpress/core-data';
import {
	createBlock,
	store as blocksStore,
	type Block,
} from '@wordpress/blocks';
import type { RichTextValue } from '@wordpress/rich-text';
import { unlock } from '../lock-unlock';
import { name as FOOTNOTES_BLOCK_NAME } from './';
import type { FootnotesContext } from './types';

export const formatName = 'core/footnote';

const { usesContextKey } = unlock( privateApis );
const POST_CONTENT_BLOCK_NAME = 'core/post-content';
const SYNCED_PATTERN_BLOCK_NAME = 'core/block';

/**
 * Look for a Footnotes block in the post first, then in its synced patterns.
 * Patterns nested inside another synced pattern aren't editable.
 *
 * @param selectors                     The block editor's selectors.
 * @param selectors.getBlocks           The `getBlocks` selector.
 * @param selectors.getBlockEditingMode The `getBlockEditingMode` selector.
 * @param rootClientId                  Client ID of the post content block or pattern.
 * @param searchPatterns                Whether to search inside synced patterns.
 * @return The footnotes block, or `null` if there is none.
 */
function findFootnotesBlock(
	selectors: {
		getBlocks: ( rootClientId?: string ) => Block[];
		getBlockEditingMode: ( clientId: string ) => string;
	},
	rootClientId?: string,
	searchPatterns = true
): Block | null {
	const { getBlocks, getBlockEditingMode } = selectors;
	const queue = [ ...getBlocks( rootClientId ) ];
	const patterns: string[] = [];
	while ( queue.length ) {
		const block = queue.shift()!;
		if ( block.name === FOOTNOTES_BLOCK_NAME ) {
			return block;
		}
		if ( block.name === SYNCED_PATTERN_BLOCK_NAME ) {
			if ( searchPatterns ) {
				patterns.push( block.clientId );
			}
		} else if ( block.name !== 'core/post-template' ) {
			queue.push( ...block.innerBlocks );
		}
	}
	for ( const clientId of patterns ) {
		const footnotes = findFootnotesBlock( selectors, clientId, false );
		// The Footnotes block makes itself editable only when it shows the
		// post being edited and its pattern is editable.
		if (
			footnotes &&
			getBlockEditingMode( footnotes.clientId ) === 'contentOnly'
		) {
			return footnotes;
		}
	}
	return null;
}

export const format = {
	title: __( 'Footnote' ),
	tagName: 'sup',
	className: 'fn',
	attributes: {
		'data-fn': 'data-fn',
	},
	interactive: true,
	contentEditable: false,
	[ usesContextKey ]: [ 'postType', 'postId' ],
	edit: function Edit( {
		value,
		onChange,
		isObjectActive,
		context: { postType, postId },
	}: {
		value: RichTextValue;
		onChange: ( value: RichTextValue ) => void;
		isObjectActive: boolean;
		context: FootnotesContext;
	} ) {
		const registry = useRegistry();
		const {
			getSelectedBlockClientId,
			getBlockRootClientId,
			getBlockName,
			getBlockParentsByBlockName,
		} = registry.select( blockEditorStore );
		const isFootnotesSupported = useSelect(
			( select ) => {
				if (
					! select( blocksStore ).getBlockType( 'core/footnotes' )
				) {
					return false;
				}

				const allowedBlocks =
					select( blockEditorStore ).getSettings().allowedBlockTypes;
				if (
					allowedBlocks === false ||
					( Array.isArray( allowedBlocks ) &&
						! allowedBlocks.includes( 'core/footnotes' ) )
				) {
					return false;
				}

				const entityRecord = select( coreDataStore ).getEntityRecord(
					'postType',
					postType!,
					postId!
				) as { meta?: { footnotes?: string } } | undefined;

				if ( 'string' !== typeof entityRecord?.meta?.footnotes ) {
					return false;
				}

				// Checks if the selected block lives within a pattern.
				const {
					getBlockParentsByBlockName: _getBlockParentsByBlockName,
					getSelectedBlockClientId: _getSelectedBlockClientId,
					getBlockName: _getBlockName,
					canInsertBlockType: _canInsertBlockType,
				} = select( blockEditorStore );

				const selectedClientId = _getSelectedBlockClientId();

				if ( ! selectedClientId ) {
					return false;
				}

				// Check if the selected block itself is a footnotes block.
				if (
					_getBlockName( selectedClientId ) === FOOTNOTES_BLOCK_NAME
				) {
					return false;
				}

				// When the post has no footnotes block, adding a footnote inserts
				// one. Don't offer it when that isn't possible, such as in a post
				// type with a locked template.
				const parentPostContent = _getBlockParentsByBlockName(
					selectedClientId,
					POST_CONTENT_BLOCK_NAME
				);
				const rootClientId = parentPostContent.length
					? parentPostContent[ parentPostContent.length - 1 ]
					: null;
				if (
					! _canInsertBlockType(
						FOOTNOTES_BLOCK_NAME,
						rootClientId
					) &&
					! findFootnotesBlock(
						select( blockEditorStore ),
						parentPostContent[ 0 ]
					)
				) {
					return false;
				}

				const parentCoreBlocks = _getBlockParentsByBlockName(
					selectedClientId,
					SYNCED_PATTERN_BLOCK_NAME
				);
				return ! parentCoreBlocks || parentCoreBlocks.length === 0;
			},
			[ postType, postId ]
		);

		const { selectionChange, selectBlock, insertBlock } =
			useDispatch( blockEditorStore );

		if ( ! isFootnotesSupported ) {
			return null;
		}

		function onClick() {
			registry.batch( () => {
				let id: string | undefined;
				if ( isObjectActive ) {
					const object = value.replacements[ value.start! ];
					id = object?.attributes?.[ 'data-fn' ];
				} else {
					// The ID doubles as the anchor target of the footnote link.
					// A CSS identifier cannot start with a digit, so a bare UUID
					// (which often does) breaks `querySelector( '#' + id )` and
					// `#id` style rules on the front end. Prefix it with a letter.
					id = `fn-${ createId() }`;
					const newValue = insertObject(
						value,
						{
							type: formatName,
							attributes: {
								'data-fn': id,
							},
							innerHTML: `<a href="#${ id }" id="${ id }-link">*</a>`,
						},
						value.end,
						value.end
					);
					newValue.start = newValue.end! - 1;
					onChange( newValue );
				}

				const selectedClientId = getSelectedBlockClientId()!;

				/*
				 * Attempts to find a common parent post content block.
				 * This allows for locating blocks within a page edited in the site editor.
				 */
				const parentPostContent = getBlockParentsByBlockName(
					selectedClientId,
					POST_CONTENT_BLOCK_NAME
				);

				let fnBlock = findFootnotesBlock(
					registry.select( blockEditorStore ),
					parentPostContent[ 0 ]
				);

				// Maybe this should all also be moved to the entity provider.
				// When there is no footnotes block in the post, create one and
				// insert it at the bottom.
				if ( ! fnBlock ) {
					let rootClientId: string | null =
						getBlockRootClientId( selectedClientId );

					while (
						rootClientId &&
						getBlockName( rootClientId ) !== POST_CONTENT_BLOCK_NAME
					) {
						rootClientId = getBlockRootClientId( rootClientId );
					}

					fnBlock = createBlock( 'core/footnotes' );

					insertBlock( fnBlock, undefined, rootClientId );
				}

				const { clientId } = fnBlock;
				const selectFootnote = () =>
					selectionChange( clientId, id!, 0, 0 );
				const [ patternId ] = getBlockParentsByBlockName(
					clientId,
					SYNCED_PATTERN_BLOCK_NAME
				);
				if ( patternId ) {
					// Select the pattern to remove its overlay. Renumbering the
					// references resets the post blocks, so a selection inside
					// the pattern would be lost until that update has finished.
					selectBlock( patternId, null );
					window.queueMicrotask( selectFootnote );
				} else {
					selectFootnote();
				}
			} );
		}

		return (
			<RichTextToolbarButton
				name="footnote"
				icon={ icon }
				title={ __( 'Footnote' ) }
				onClick={ onClick }
				isActive={ isObjectActive }
			/>
		);
	},
};
