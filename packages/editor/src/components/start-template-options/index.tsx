import { Modal, Flex, FlexItem, Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { useState, useMemo, useEffect } from '@wordpress/element';
import { __experimentalBlockPatternsList as BlockPatternsList } from '@wordpress/block-editor';
import { useSelect } from '@wordpress/data';
import { parse } from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { store as coreStore, useEntityBlockEditor } from '@wordpress/core-data';
import { store as editorStore } from '../../store';
import { TEMPLATE_POST_TYPE } from '../../store/constants';

function useFallbackTemplateContent( slug: string, isCustom = false ) {
	return useSelect(
		( select ) => {
			const { getEntityRecord, getDefaultTemplateId } =
				select( coreStore );
			const templateId = getDefaultTemplateId( {
				slug,
				is_custom: isCustom,
				ignore_empty: true,
			} );
			return templateId
				? (
						getEntityRecord(
							'postType',
							TEMPLATE_POST_TYPE,
							templateId
						) as { content?: { raw?: string } } | undefined
					 )?.content?.raw
				: undefined;
		},
		[ slug, isCustom ]
	);
}

function useStartPatterns( fallbackContent: string ) {
	const { slug, patterns } = useSelect( ( select ) => {
		const { getCurrentPostType, getCurrentPostId } = select( editorStore );
		const { getEntityRecord, getBlockPatterns } = select( coreStore );
		const postId = getCurrentPostId();
		const postType = getCurrentPostType();
		const record =
			postType && postId
				? ( getEntityRecord( 'postType', postType, postId ) as
						{ slug?: string } | undefined )
				: undefined;
		return {
			slug: record?.slug ?? '',
			patterns: getBlockPatterns() as {
				name: string;
				title: string;
				content: string;
				templateTypes?: string[];
				[ key: string ]: unknown;
			}[],
		};
	}, [] );

	const currentThemeStylesheet = useSelect(
		( select ) => select( coreStore ).getCurrentTheme()?.stylesheet,
		[]
	);

	// Duplicated from packages/block-library/src/pattern/edit.jsx.
	function injectThemeAttributeInBlockTemplateContent( block: Block ) {
		if (
			block.innerBlocks.find(
				( innerBlock ) => innerBlock.name === 'core/template-part'
			)
		) {
			block.innerBlocks = block.innerBlocks.map( ( innerBlock ) => {
				if (
					innerBlock.name === 'core/template-part' &&
					innerBlock.attributes.theme === undefined
				) {
					innerBlock.attributes.theme = currentThemeStylesheet;
				}
				return innerBlock;
			} );
		}

		if (
			block.name === 'core/template-part' &&
			block.attributes.theme === undefined
		) {
			block.attributes.theme = currentThemeStylesheet;
		}
		return block;
	}

	return useMemo( () => {
		// filter patterns that are supposed to be used in the current template being edited.
		return [
			{
				name: 'fallback',
				blocks: parse( fallbackContent ),
				title: __( 'Fallback content' ),
			},
			...patterns
				.filter( ( pattern ) => {
					return (
						Array.isArray( pattern.templateTypes ) &&
						pattern.templateTypes.some( ( templateType ) =>
							slug.startsWith( templateType )
						)
					);
				} )
				.map( ( pattern ) => {
					return {
						...pattern,
						blocks: parse( pattern.content ).map( ( block ) =>
							injectThemeAttributeInBlockTemplateContent( block )
						),
					};
				} ),
		];
	}, [ fallbackContent, slug, patterns ] );
}

function PatternSelection( {
	fallbackContent,
	onChoosePattern,
	postType,
}: {
	fallbackContent: string;
	onChoosePattern: () => void;
	postType: string;
} ) {
	const [ , , onChange ] = useEntityBlockEditor( 'postType', postType );
	const blockPatterns = useStartPatterns( fallbackContent );
	return (
		<BlockPatternsList
			blockPatterns={ blockPatterns }
			onClickPattern={ ( _pattern: unknown, blocks: Block[] ) => {
				onChange( blocks, { selection: undefined } );
				onChoosePattern();
			} }
		/>
	);
}

function StartModal( {
	slug,
	isCustom,
	onClose,
	postType,
}: {
	slug: string;
	isCustom?: boolean;
	onClose: () => void;
	postType: string;
} ) {
	const fallbackContent = useFallbackTemplateContent( slug, isCustom );
	if ( ! fallbackContent ) {
		return null;
	}
	return (
		<Modal
			className="editor-start-template-options__modal"
			title={ __( 'Choose a pattern' ) }
			{ ...( { closeLabel: __( 'Cancel' ) } as object ) }
			focusOnMount="firstElement"
			onRequestClose={ onClose }
			isFullScreen
		>
			<div className="editor-start-template-options__modal-content">
				<PatternSelection
					fallbackContent={ fallbackContent }
					onChoosePattern={ () => {
						onClose();
					} }
					postType={ postType }
				/>
			</div>
			<Flex
				className="editor-start-template-options__modal__actions"
				justify="flex-end"
				expanded={ false }
			>
				<FlexItem>
					<Button
						__next40pxDefaultSize
						variant="tertiary"
						onClick={ onClose }
					>
						{ __( 'Skip' ) }
					</Button>
				</FlexItem>
			</Flex>
		</Modal>
	);
}

export default function StartTemplateOptions() {
	const [ isClosed, setIsClosed ] = useState( false );
	const { shouldOpenModal, slug, isCustom, postType, postId } = useSelect(
		( select ) => {
			const { getCurrentPostType, getCurrentPostId } =
				select( editorStore );
			const _postType = getCurrentPostType();
			const _postId = getCurrentPostId();
			const { getEditedEntityRecord, getEntityRecordNonTransientEdits } =
				select( coreStore );
			const templateRecord = (
				_postType && _postId
					? getEditedEntityRecord( 'postType', _postType, _postId )
					: undefined
			) as
				| { content?: string; slug?: string; is_custom?: boolean }
				| undefined;
			// Read non-transient edits directly. `isEditedPostDirty` /
			// `hasEditsForEntityRecord` also return true while the CRDT
			// sync manager's phantom save (fired off `receiveEntityRecords`
			// at boot) is in flight, which would suppress the modal.
			const hasEdits =
				!! _postType &&
				!! _postId &&
				Object.keys(
					getEntityRecordNonTransientEdits(
						'postType',
						_postType,
						_postId
					) ?? {}
				).length > 0;

			return {
				shouldOpenModal:
					! hasEdits &&
					'' === templateRecord?.content &&
					TEMPLATE_POST_TYPE === _postType,
				slug: templateRecord?.slug ?? '',
				isCustom: templateRecord?.is_custom,
				postType: _postType ?? '',
				postId: _postId,
			};
		},
		[]
	);

	useEffect( () => {
		// Should reset the modal state when navigating to a new page/post.
		setIsClosed( false );
	}, [ postType, postId ] );

	if ( ! shouldOpenModal || isClosed ) {
		return null;
	}

	return (
		<StartModal
			slug={ slug }
			isCustom={ isCustom }
			postType={ postType }
			onClose={ () => setIsClosed( true ) }
		/>
	);
}
