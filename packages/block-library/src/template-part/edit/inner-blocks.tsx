import type { ElementType } from 'react';
import { useEntityBlockEditor, store as coreStore } from '@wordpress/core-data';
import type { WpTemplatePart } from '@wordpress/core-data';
import {
	BlockControls,
	InnerBlocks,
	useInnerBlocksProps,
	useSettings,
	store as blockEditorStore,
	useBlockEditingMode,
} from '@wordpress/block-editor';
import { useSelect } from '@wordpress/data';
import { ToolbarButton, ToolbarGroup } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { useMemo } from '@wordpress/element';
import { parse } from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import type { TemplatePartAttributes } from '../types';
import { unlock } from '../../lock-unlock';
import useInnerBlocksOverrides from '../../utils/use-inner-blocks-overrides';

type EditorLayout = NonNullable<
	Parameters< typeof useInnerBlocksProps >[ 1 ]
>[ 'layout' ];

type LayoutConfig = TemplatePartAttributes[ 'layout' ];

const EMPTY_ARRAY: Block[] = [];

interface InnerBlocksProps {
	postId: string;
	clientId: string;
	content?: TemplatePartAttributes[ 'content' ];
	setAttributes: ( attributes: Partial< TemplatePartAttributes > ) => void;
	hasInnerBlocks?: boolean;
	layout?: LayoutConfig;
	tagName: ElementType;
	blockProps: Record< string, unknown >;
}

function useRenderAppender( hasInnerBlocks?: boolean ) {
	const blockEditingMode = useBlockEditingMode();
	// Disable appending when the editing mode is 'contentOnly'. This is so that the user can't
	// append into a template part when editing a page in the site editor. See
	// DisableNonPageContentBlocks. Ideally instead of (mis)using editing mode there would be a
	// block editor API for achieving this.
	if ( blockEditingMode === 'contentOnly' ) {
		return false;
	}
	if ( ! hasInnerBlocks ) {
		return InnerBlocks.ButtonBlockAppender;
	}
	return undefined;
}

function useLayout( layout?: LayoutConfig ): EditorLayout {
	const themeSupportsLayout = useSelect( ( select ) => {
		const { getSettings } = select( blockEditorStore );
		return getSettings()?.supportsLayout;
	}, [] );
	const [ defaultLayout ] = useSettings( 'layout' );
	if ( themeSupportsLayout ) {
		return (
			layout?.inherit ? defaultLayout || {} : layout
		) as EditorLayout;
	}
	return undefined;
}

function NonEditableTemplatePartPreview( {
	postId: id,
	clientId,
	content: overrides,
	setAttributes,
	layout,
	tagName: TagName,
	blockProps,
}: InnerBlocksProps ) {
	useBlockEditingMode( 'disabled' );

	const { content, editedBlocks } = useSelect(
		( select ) => {
			if ( ! id ) {
				return {};
			}
			const { getEditedEntityRecord } = select( coreStore );
			const editedRecord = getEditedEntityRecord(
				'postType',
				'wp_template_part',
				id,
				// @ts-expect-error Bug: the selector ignores the query, so `context` has no effect.
				{ context: 'view' }
			) as unknown as
				( WpTemplatePart & { blocks?: Block[] } ) | undefined;
			return {
				editedBlocks: editedRecord!.blocks,
				content: editedRecord!.content,
			};
		},
		[ id ]
	);

	const blocks = useMemo( () => {
		if ( ! id ) {
			return undefined;
		}

		if ( editedBlocks ) {
			return editedBlocks;
		}

		if ( ! content || typeof content !== 'string' ) {
			return [];
		}

		return parse( content );
	}, [ id, editedBlocks, content ] );

	// Show the overrides of this instance, without editing them.
	const { value } = useInnerBlocksOverrides( {
		clientId,
		blocks: blocks ?? EMPTY_ARRAY,
		content: overrides,
		setAttributes,
	} );

	const innerBlocksProps = useInnerBlocksProps( blockProps, {
		value: blocks ? value : undefined,
		onInput: () => {},
		onChange: () => {},
		renderAppender: false,
		layout: useLayout( layout ),
	} );

	return <TagName { ...innerBlocksProps } />;
}

function EditableTemplatePartInnerBlocks( {
	postId: id,
	clientId,
	content,
	setAttributes,
	hasInnerBlocks,
	layout,
	tagName: TagName,
	blockProps,
}: InnerBlocksProps ) {
	const { onNavigateToEntityRecord, isSection } = useSelect(
		( select ) => {
			const { getSettings, isSectionBlock } = unlock(
				select( blockEditorStore )
			);
			return {
				onNavigateToEntityRecord:
					getSettings().onNavigateToEntityRecord,
				isSection: isSectionBlock( clientId ),
			};
		},
		[ clientId ]
	);

	const [ blocks, onInput, onChange ] = useEntityBlockEditor(
		'postType',
		'wp_template_part',
		{ id }
	);

	// While the template part is a section of the template, a Group in it
	// can have its inner blocks overridden by this instance. Once the
	// template part itself is edited, the Group shows its own inner blocks.
	const overrides = useInnerBlocksOverrides( {
		clientId,
		blocks: blocks ?? EMPTY_ARRAY,
		content,
		setAttributes,
		isEnabled: isSection,
	} );
	const isOverriding = overrides.hasOverrideAreas;

	const innerBlocksProps = useInnerBlocksProps( blockProps, {
		value: isOverriding ? overrides.value : blocks,
		onInput: isOverriding ? overrides.onInput : onInput,
		onChange: isOverriding ? overrides.onChange : onChange,
		renderAppender: useRenderAppender( hasInnerBlocks ),
		layout: useLayout( layout ),
	} );

	const blockEditingMode = useBlockEditingMode();

	const customProps =
		blockEditingMode === 'contentOnly' && onNavigateToEntityRecord
			? {
					onDoubleClick: () =>
						onNavigateToEntityRecord( {
							postId: id,
							postType: 'wp_template_part',
						} ),
				}
			: {};

	return (
		<>
			{ isOverriding && (
				<BlockControls group="other">
					<ToolbarGroup>
						<ToolbarButton
							onClick={ () =>
								setAttributes( { content: undefined } )
							}
							disabled={ ! overrides.hasInnerBlocksOverrides }
						>
							{ __( 'Reset' ) }
						</ToolbarButton>
					</ToolbarGroup>
				</BlockControls>
			) }
			<TagName { ...innerBlocksProps } { ...customProps } />
		</>
	);
}

export default function TemplatePartInnerBlocks( {
	postId: id,
	clientId,
	content,
	setAttributes,
	hasInnerBlocks,
	layout,
	tagName: TagName,
	blockProps,
}: InnerBlocksProps ) {
	const { canViewTemplatePart, canEditTemplatePart } = useSelect(
		( select ) => {
			return {
				canViewTemplatePart: !! select( coreStore ).canUser( 'read', {
					kind: 'postType',
					name: 'wp_template_part',
					id,
				} ),
				canEditTemplatePart: !! select( coreStore ).canUser( 'update', {
					kind: 'postType',
					name: 'wp_template_part',
					id,
				} ),
			};
		},
		[ id ]
	);

	if ( ! canViewTemplatePart ) {
		return null;
	}

	const TemplatePartInnerBlocksComponent = canEditTemplatePart
		? EditableTemplatePartInnerBlocks
		: NonEditableTemplatePartPreview;

	return (
		<TemplatePartInnerBlocksComponent
			postId={ id }
			clientId={ clientId }
			content={ content }
			setAttributes={ setAttributes }
			hasInnerBlocks={ hasInnerBlocks }
			layout={ layout }
			tagName={ TagName }
			blockProps={ blockProps }
		/>
	);
}
