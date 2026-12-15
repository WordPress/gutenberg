import type { ElementType } from 'react';
import { useEntityBlockEditor, store as coreStore } from '@wordpress/core-data';
import type { WpTemplatePart } from '@wordpress/core-data';
import {
	InnerBlocks,
	useInnerBlocksProps,
	useSettings,
	store as blockEditorStore,
	useBlockEditingMode,
} from '@wordpress/block-editor';
import { useSelect } from '@wordpress/data';
import { useMemo } from '@wordpress/element';
import { parse } from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import type { TemplatePartAttributes } from '../types';
import useSlotFills from '../../utils/use-slot-fills';
import SlotFillControls from '../../utils/slot-fill-controls';

type EditorLayout = NonNullable<
	Parameters< typeof useInnerBlocksProps >[ 1 ]
>[ 'layout' ];

type LayoutConfig = TemplatePartAttributes[ 'layout' ];

const EMPTY_ARRAY: Block[] = [];

interface InnerBlocksProps {
	postId: string;
	clientId: string;
	slots?: TemplatePartAttributes[ 'slots' ];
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
	slots,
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

	// Show the template part's Slots filled with this block's blocks.
	const { value } = useSlotFills( {
		clientId,
		blocks: blocks ?? EMPTY_ARRAY,
		fills: slots,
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
	slots,
	setAttributes,
	hasInnerBlocks,
	layout,
	tagName: TagName,
	blockProps,
}: InnerBlocksProps ) {
	const onNavigateToEntityRecord = useSelect(
		( select ) =>
			select( blockEditorStore ).getSettings().onNavigateToEntityRecord,
		[]
	);

	const [ blocks, onInput, onChange ] = useEntityBlockEditor(
		'postType',
		'wp_template_part',
		{ id }
	);

	// The template part's Slots are filled with this block's own blocks,
	// and edits in them are saved to this block. Edits outside the Slots are
	// saved to the template part.
	const slotFills = useSlotFills( {
		clientId,
		blocks: blocks ?? EMPTY_ARRAY,
		fills: slots,
		setAttributes,
		onSourceChange: onChange,
		onSourceInput: onInput,
	} );
	const { hasSlots } = slotFills;

	const innerBlocksProps = useInnerBlocksProps( blockProps, {
		value: hasSlots ? slotFills.value : blocks,
		onInput: hasSlots ? slotFills.onInput : onInput,
		onChange: hasSlots ? slotFills.onChange : onChange,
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
			<SlotFillControls
				fills={ slots }
				unusedFillNames={ slotFills.unusedFillNames }
				setFills={ ( fills ) => setAttributes( { slots: fills } ) }
				showReset={ hasSlots }
			/>
			<TagName { ...innerBlocksProps } { ...customProps } />
		</>
	);
}

export default function TemplatePartInnerBlocks( {
	postId: id,
	clientId,
	slots,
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
			slots={ slots }
			setAttributes={ setAttributes }
			hasInnerBlocks={ hasInnerBlocks }
			layout={ layout }
			tagName={ TagName }
			blockProps={ blockProps }
		/>
	);
}
