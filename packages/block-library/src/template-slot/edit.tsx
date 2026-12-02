import { __ } from '@wordpress/i18n';
import {
	BlockContextProvider,
	InnerBlocks,
	store as blockEditorStore,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import { useEntityBlockEditor, store as coreStore } from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';

/**
 * The context of the blocks of a template rendered in the slot.
 *
 * The editor names the template to render in the slot through
 * `templateSlotId`. The blocks of that template stand for the post it renders,
 * like the rest of the canvas, so they only need the name taken away: a slot
 * among them is that template's own, and holds what it shows on its own.
 */
const SLOTTED_TEMPLATE_CONTEXT = { templateSlotId: undefined };

type BlockList = ReturnType< typeof useEntityBlockEditor >[ 0 ];
type BlockListChange = ReturnType< typeof useEntityBlockEditor >[ 1 ];

type SlottedTemplateLoadedProps = {
	blockProps: ReturnType< typeof useBlockProps >;
	blocks: BlockList;
	onInput: BlockListChange;
	onChange: BlockListChange;
};

function SlottedTemplateLoaded( {
	blockProps,
	blocks,
	onInput,
	onChange,
}: SlottedTemplateLoadedProps ) {
	const innerBlocksProps = useInnerBlocksProps( blockProps, {
		value: blocks,
		onInput,
		onChange,
	} );

	return (
		<BlockContextProvider value={ SLOTTED_TEMPLATE_CONTEXT }>
			<div { ...innerBlocksProps } />
		</BlockContextProvider>
	);
}

/**
 * Renders the blocks of the template rendered inside this one, editable, in
 * place of what the slot holds.
 *
 * @param props            Component props.
 * @param props.templateId ID of the template rendered in the slot.
 */
function SlottedTemplate( { templateId }: { templateId: string } ) {
	const [ blocks, onInput, onChange ] = useEntityBlockEditor(
		'postType',
		'wp_template',
		{ id: templateId }
	);

	// Wait for the template before mounting the inner blocks area, so that an
	// empty `blocks` value means an empty template rather than one that has
	// not loaded yet.
	const hasLoadedTemplate = useSelect(
		( select ) =>
			select( coreStore ).getEntityRecord(
				'postType',
				'wp_template',
				templateId
			) !== undefined ||
			select( coreStore ).hasFinishedResolution( 'getEntityRecord', [
				'postType',
				'wp_template',
				templateId,
			] ),
		[ templateId ]
	);

	const blockProps = useBlockProps();

	if ( ! hasLoadedTemplate ) {
		return <div { ...blockProps } />;
	}

	return (
		<SlottedTemplateLoaded
			blockProps={ blockProps }
			blocks={ blocks }
			onInput={ onInput }
			onChange={ onChange }
		/>
	);
}

/**
 * Renders what the slot holds: what the template shows when it is rendered on
 * its own.
 *
 * @param props          Component props.
 * @param props.clientId Client ID of the block.
 */
function OwnContent( { clientId }: { clientId: string } ) {
	const hasInnerBlocks = useSelect(
		( select ) => select( blockEditorStore ).getBlockCount( clientId ) > 0,
		[ clientId ]
	);
	const innerBlocksProps = useInnerBlocksProps( useBlockProps(), {
		renderAppender: hasInnerBlocks
			? undefined
			: InnerBlocks.ButtonBlockAppender,
		placeholder: (
			<p className="wp-block-template-slot__placeholder">
				{ __(
					'Other templates appear here. Add the blocks this template shows when it’s used on its own.'
				) }
			</p>
		),
	} );

	return <div { ...innerBlocksProps } />;
}

/**
 * Tells whether a slot belongs to the template at the root of the canvas.
 *
 * A template renders the templates inside it in its slot, which the front end
 * looks for among the blocks of that template alone: not among the ones of its
 * template parts, nor among the ones of a template rendered in the slot.
 * Whatever a block renders on the canvas that way is its controlled inner
 * blocks, so the slot belongs to the root template when no block above it has
 * controlled inner blocks.
 *
 * A template holds one slot at most, since the block can only be used once, and
 * a template with a slot of its own is never shown inside another.
 *
 * @param clientId Client ID of the slot.
 * @return Whether the slot belongs to the template at the root of the canvas.
 */
function useIsInRootTemplate( clientId: string ) {
	return useSelect(
		( select ) => {
			const { getBlockParents, areInnerBlocksControlled } =
				select( blockEditorStore );

			return ! getBlockParents( clientId ).some( ( parentClientId ) =>
				areInnerBlocksControlled( parentClientId )
			);
		},
		[ clientId ]
	);
}

type TemplateSlotEditProps = {
	clientId: string;
	context: { templateSlotId?: string };
};

export default function TemplateSlotEdit( {
	clientId,
	context: { templateSlotId },
}: TemplateSlotEditProps ) {
	const isInRootTemplate = useIsInRootTemplate( clientId );

	// The editor names the template to render for the template at the root
	// of the canvas, which renders it in its slot.
	if ( templateSlotId && isInRootTemplate ) {
		return <SlottedTemplate templateId={ templateSlotId } />;
	}

	return <OwnContent clientId={ clientId } />;
}
