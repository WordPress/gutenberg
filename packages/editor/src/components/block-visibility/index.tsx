import { useSelect, useDispatch } from '@wordpress/data';
import { store as preferencesStore } from '@wordpress/preferences';
import { hasBlockSupport, store as blocksStore } from '@wordpress/blocks';
import type { BlockType } from '@wordpress/blocks';
import { useMemo } from '@wordpress/element';
import { Button as WCButton } from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import { privateApis as blockEditorPrivateApis } from '@wordpress/block-editor';
import { store as editorStore } from '../../store';
import { unlock } from '../../lock-unlock';

const { BlockManager } = unlock( blockEditorPrivateApis );
const EMPTY_ARRAY: string[] = [];

export default function BlockVisibility() {
	const { showBlockTypes, hideBlockTypes } = unlock(
		useDispatch( editorStore )
	);

	const {
		blockTypes,
		getBlockVariations,
		allowedBlockTypes: _allowedBlockTypes,
		hiddenBlockTypes: _hiddenBlockTypes,
	} = useSelect( ( select ) => {
		return {
			blockTypes: select( blocksStore ).getBlockTypes(),
			getBlockVariations: select( blocksStore ).getBlockVariations,
			allowedBlockTypes:
				select( editorStore ).getEditorSettings().allowedBlockTypes,
			hiddenBlockTypes:
				( select( preferencesStore ).get(
					'core',
					'hiddenBlockTypes'
				) as string[] | undefined ) ?? EMPTY_ARRAY,
		};
	}, [] );

	const allowedBlockTypes = useMemo( () => {
		if ( _allowedBlockTypes === true ) {
			return blockTypes;
		}
		if ( ! Array.isArray( _allowedBlockTypes ) ) {
			return [];
		}
		return blockTypes.filter( ( { name } ) =>
			_allowedBlockTypes.includes( name )
		);
	}, [ _allowedBlockTypes, blockTypes ] );

	const filteredBlockTypes = allowedBlockTypes.filter(
		( blockType ) =>
			hasBlockSupport( blockType, 'inserter', true ) &&
			( ! blockType.parent ||
				blockType.parent.includes( 'core/post-content' ) )
	);

	// Some hidden blocks become unregistered
	// by removing for instance the plugin that registered them, yet
	// they're still remain as hidden by the user's action.
	// We consider "hidden", blocks which were hidden and
	// are still registered.
	const hiddenBlockTypes = _hiddenBlockTypes.filter( ( hiddenBlock ) => {
		return filteredBlockTypes.some(
			( registeredBlock ) => registeredBlock.name === hiddenBlock
		);
	} );

	const selectedBlockTypes = filteredBlockTypes.filter(
		( blockType ) => ! hiddenBlockTypes.includes( blockType.name )
	);

	// Hidden variations are stored along with the hidden blocks, as
	// `blockName/variationName`.
	const getHiddenVariations = ( types: BlockType[] ) =>
		types.flatMap( ( { name } ) =>
			( getBlockVariations( name, 'inserter' ) ?? [] )
				.map( ( variation ) => `${ name }/${ variation.name }` )
				.filter( ( id ) => _hiddenBlockTypes.includes( id ) )
		);
	const hiddenVariations = getHiddenVariations( filteredBlockTypes );

	// The variations of a hidden block don't add to the count.
	const numberOfHiddenBlocks =
		filteredBlockTypes.length -
		selectedBlockTypes.length +
		getHiddenVariations( selectedBlockTypes ).length;

	function enableAllBlockTypes() {
		showBlockTypes( [ ...hiddenBlockTypes, ...hiddenVariations ] );
	}

	const onChangeHiddenVariations = ( newHiddenVariations: string[] ) => {
		showBlockTypes(
			hiddenVariations.filter(
				( id ) => ! newHiddenVariations.includes( id )
			)
		);
		hideBlockTypes( newHiddenVariations );
	};

	const onChangeSelectedBlockTypes = (
		newSelectedBlockTypes: Array< { name: string } >
	) => {
		if ( selectedBlockTypes.length > newSelectedBlockTypes.length ) {
			const blockTypesToHide = selectedBlockTypes.filter(
				( blockType ) =>
					! newSelectedBlockTypes.find(
						( { name } ) => name === blockType.name
					)
			);
			hideBlockTypes( blockTypesToHide.map( ( { name } ) => name ) );
		} else if ( selectedBlockTypes.length < newSelectedBlockTypes.length ) {
			const blockTypesToShow = newSelectedBlockTypes.filter(
				( blockType ) =>
					! selectedBlockTypes.find(
						( { name } ) => name === blockType.name
					)
			);
			showBlockTypes( blockTypesToShow.map( ( { name } ) => name ) );
		}
	};

	return (
		<div className="editor-block-visibility">
			{ !! numberOfHiddenBlocks && (
				<div className="editor-block-visibility__disabled-blocks-count">
					{ sprintf(
						/* translators: %d: number of blocks. */
						_n(
							'%d block is hidden.',
							'%d blocks are hidden.',
							numberOfHiddenBlocks
						),
						numberOfHiddenBlocks
					) }
					<WCButton
						__next40pxDefaultSize
						variant="link"
						onClick={ enableAllBlockTypes }
					>
						{ __( 'Reset' ) }
					</WCButton>
				</div>
			) }
			<BlockManager
				blockTypes={ filteredBlockTypes }
				selectedBlockTypes={ selectedBlockTypes }
				onChange={ onChangeSelectedBlockTypes }
				showSelectAll={ false }
				hiddenVariations={ hiddenVariations }
				onChangeHiddenVariations={ onChangeHiddenVariations }
			/>
		</div>
	);
}
