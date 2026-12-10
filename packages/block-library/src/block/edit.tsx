import clsx from 'clsx';
import { useSelect, useDispatch, useRegistry } from '@wordpress/data';
import { useRef, useMemo, useState } from '@wordpress/element';
import { store as coreStore } from '@wordpress/core-data';
import {
	Placeholder,
	Spinner as WCSpinner,
	ToolbarButton,
	ToolbarGroup,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import {
	useInnerBlocksProps,
	RecursionProvider,
	useHasRecursion,
	useBlockProps,
	Warning,
	privateApis as blockEditorPrivateApis,
	store as blockEditorStore,
	BlockControls,
	InnerBlocks,
} from '@wordpress/block-editor';
import { privateApis as patternsPrivateApis } from '@wordpress/patterns';
import { getBlockBindingsSource, parse } from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { unlock } from '../lock-unlock';
import EditOriginalInspectorButton from '../utils/edit-original-inspector-button';
import {
	applyInnerBlocksOverrides,
	getInnerBlocksOverrides,
	getSerializedOverrideAreas,
	updateInnerBlocksOverrides,
} from './inner-blocks-overrides';
import type {
	PatternRecord,
	ReusableBlockControlProps,
	ReusableBlockEditProps,
} from './types';

const { useLayoutClasses } = unlock( blockEditorPrivateApis );
const { isOverridableBlock } = unlock( patternsPrivateApis );

const fullAlignments = [ 'full', 'wide', 'left', 'right' ];

const useInferredLayout = (
	blocks: Block[],
	parentLayout?: { type?: string }
) => {
	const initialInferredAlignmentRef = useRef< 'full' | null | undefined >(
		undefined
	);

	return useMemo( () => {
		// Exit early if the pattern's blocks haven't loaded yet.
		if ( ! blocks?.length ) {
			return {};
		}

		let alignment = initialInferredAlignmentRef.current;

		// Only track the initial alignment so that temporarily removed
		// alignments can be reapplied.
		if ( alignment === undefined ) {
			const isConstrained = parentLayout?.type === 'constrained';
			const hasFullAlignment = blocks.some( ( block ) =>
				fullAlignments.includes( block.attributes.align as string )
			);

			alignment = isConstrained && hasFullAlignment ? 'full' : null;
			initialInferredAlignmentRef.current = alignment;
		}

		const layout = alignment ? parentLayout : undefined;

		return { alignment, layout };
	}, [ blocks, parentLayout ] );
};

function RecursionWarning() {
	const blockProps = useBlockProps();
	return (
		<div { ...blockProps }>
			<Warning>
				{ __( 'Block cannot be rendered inside itself.' ) }
			</Warning>
		</div>
	);
}

const NOOP = () => {};

// Wrap the main Edit function for the pattern block with a recursion wrapper
// that allows short-circuiting rendering as early as possible, before any
// of the other effects in the block edit have run.
export default function ReusableBlockEditRecursionWrapper(
	props: ReusableBlockEditProps
) {
	const { ref } = props.attributes;
	const hasAlreadyRendered = useHasRecursion( ref );

	if ( hasAlreadyRendered ) {
		return <RecursionWarning />;
	}

	return (
		<RecursionProvider uniqueId={ ref }>
			<ReusableBlockEdit { ...props } />
		</RecursionProvider>
	);
}

function ReusableBlockControl( {
	recordId,
	canOverrideBlocks,
	hasContent,
	handleEditOriginal,
	resetContent,
}: ReusableBlockControlProps ) {
	const canUserEdit = useSelect(
		( select ) =>
			!! select( coreStore ).canUser( 'update', {
				kind: 'postType',
				name: 'wp_block',
				id: recordId,
			} ),
		[ recordId ]
	);

	return (
		<>
			{ canUserEdit && !! handleEditOriginal && (
				<BlockControls group="other">
					<ToolbarGroup>
						<ToolbarButton onClick={ handleEditOriginal }>
							{ __( 'Edit original' ) }
						</ToolbarButton>
					</ToolbarGroup>
				</BlockControls>
			) }

			{ canOverrideBlocks && (
				<BlockControls group="other">
					<ToolbarGroup>
						<ToolbarButton
							onClick={ resetContent }
							disabled={ ! hasContent }
						>
							{ __( 'Reset' ) }
						</ToolbarButton>
					</ToolbarGroup>
				</BlockControls>
			) }
		</>
	);
}

const EMPTY_OBJECT: Record< string, unknown > = {};
const EMPTY_ARRAY: Block[] = [];

function ReusableBlockEdit( {
	name,
	clientId,
	attributes: { ref, content },
	__unstableParentLayout: parentLayout,
	setAttributes,
}: ReusableBlockEditProps ) {
	const { record, isResolving } = useSelect(
		( select ) => {
			// Prefer the `edit` record once it's loaded, for example by "Edit
			// original", so the pattern's edits and saves show up straight
			// away. core-data doesn't update `view` records.
			if (
				select( coreStore ).hasEntityRecord(
					'postType',
					'wp_block',
					ref
				)
			) {
				return {
					record: select( coreStore ).getEditedEntityRecord(
						'postType',
						'wp_block',
						ref
					) as PatternRecord | undefined,
					isResolving: false,
				};
			}
			// Otherwise use the `view` record, which every user who can read
			// the pattern can load, even if they can't edit it.
			const args: [ string, string, number, { context: string } ] = [
				'postType',
				'wp_block',
				ref!,
				{ context: 'view' },
			];
			const viewRecord = select( coreStore ).getEntityRecord(
				...args
			) as PatternRecord | undefined;
			return {
				record: viewRecord,
				// Not `isResolving`: resolution starts after a timeout, so on the
				// first render it'd read as missing and flash the warning.
				isResolving:
					! viewRecord &&
					! select( coreStore ).hasFinishedResolution(
						'getEntityRecord',
						args
					),
			};
		},
		[ ref ]
	);
	// The `view` record's content is an object with its raw value, the
	// `edit` record's is the raw value itself.
	const patternContent =
		typeof record?.content === 'object'
			? record.content?.raw
			: record?.content;
	const blocks = useMemo( () => {
		if ( record?.blocks ) {
			return record.blocks;
		}
		// Once the pattern is edited, its content is a function that
		// serializes its blocks, which are returned above.
		return typeof patternContent === 'string' && patternContent
			? parse( patternContent )
			: EMPTY_ARRAY;
	}, [ record?.blocks, patternContent ] );
	const isMissing = ! isResolving && ! record;

	const {
		__unstableMarkLastChangeAsPersistent,
		__unstableMarkNextChangeAsNotPersistent,
	} = useDispatch( blockEditorStore );
	const registry = useRegistry();

	// A Group in the pattern can have its inner blocks overridden, rather than
	// its attributes. The instance stores them serialized in its `content`
	// attribute, under the Group's name, as `innerBlocks`.
	const originalAreas = useMemo(
		() => getSerializedOverrideAreas( blocks ),
		[ blocks ]
	);
	const hasOverrideAreas = Object.keys( originalAreas ).length > 0;
	// A string, so that edits to other overrides, which change `content`,
	// don't parse the inner blocks again and reset the canvas.
	const innerBlocksOverridesKey = hasOverrideAreas
		? JSON.stringify(
				getInnerBlocksOverrides(
					content as
						Record< string, Record< string, unknown > > | undefined
				)
			)
		: '';
	const blocksWithOverrides = useMemo(
		() =>
			innerBlocksOverridesKey
				? applyInnerBlocksOverrides(
						blocks,
						JSON.parse( innerBlocksOverridesKey )
					)
				: blocks,
		[ blocks, innerBlocksOverridesKey ]
	);
	// The blocks last edited in the canvas. They're given back as the value
	// while they match the overrides, so that the canvas isn't reset.
	const [ editedBlocks, setEditedBlocks ] = useState< {
		value: Block[];
		blocks: Block[];
		key: string;
	} | null >( null );
	const value =
		editedBlocks &&
		editedBlocks.blocks === blocks &&
		editedBlocks.key === innerBlocksOverridesKey
			? editedBlocks.value
			: blocksWithOverrides;

	const updateOverrides = ( nextBlocks: Block[], isPersistent: boolean ) => {
		// Read the attribute from the store, as other overrides may have
		// changed it since the last render.
		const currentContent = registry
			.select( blockEditorStore )
			.getBlockAttributes( clientId )?.content as
			Record< string, Record< string, unknown > > | undefined;
		const nextContent = updateInnerBlocksOverrides(
			currentContent,
			nextBlocks,
			originalAreas
		);
		const nextKey = JSON.stringify(
			getInnerBlocksOverrides( nextContent )
		);
		setEditedBlocks( { value: nextBlocks, blocks, key: nextKey } );
		if (
			nextKey !==
			JSON.stringify( getInnerBlocksOverrides( currentContent ) )
		) {
			if ( ! isPersistent ) {
				__unstableMarkNextChangeAsNotPersistent();
			}
			setAttributes( { content: nextContent } );
		}
	};

	const {
		onNavigateToEntityRecord,
		hasPatternOverridesSource,
		supportedBlockTypesRaw,
	} = useSelect( ( select ) => {
		const { getSettings } = select( blockEditorStore );
		// For editing link to the site editor if the theme and user permissions support it.
		return {
			onNavigateToEntityRecord: getSettings().onNavigateToEntityRecord,
			hasPatternOverridesSource: !! getBlockBindingsSource(
				'core/pattern-overrides'
			),
			supportedBlockTypesRaw:
				getSettings().__experimentalBlockBindingsSupportedAttributes ||
				EMPTY_OBJECT,
		};
	}, [] );

	const canOverrideBlocks = useMemo( () => {
		const supportedBlockTypes = Object.keys( supportedBlockTypesRaw );
		const hasOverridableBlocks = (
			_blocks?: Block[]
		): boolean | undefined =>
			_blocks?.some( ( block ) => {
				if (
					supportedBlockTypes.includes( block.name ) &&
					isOverridableBlock( block )
				) {
					return true;
				}
				return hasOverridableBlocks( block.innerBlocks );
			} );
		return hasPatternOverridesSource && hasOverridableBlocks( blocks );
	}, [ hasPatternOverridesSource, blocks, supportedBlockTypesRaw ] );

	const { alignment, layout } = useInferredLayout( blocks, parentLayout );
	const layoutClasses = useLayoutClasses( { layout }, name );

	const blockProps = useBlockProps( {
		className: clsx(
			'block-library-block__reusable-block-container',
			layout && layoutClasses,
			{ [ `align${ alignment }` ]: alignment }
		),
	} );

	const innerBlocksProps = useInnerBlocksProps( blockProps, {
		layout,
		value,
		onInput: hasOverrideAreas
			? ( nextBlocks: Block[] ) => updateOverrides( nextBlocks, false )
			: NOOP,
		onChange: hasOverrideAreas
			? ( nextBlocks: Block[] ) => updateOverrides( nextBlocks, true )
			: NOOP,
		renderAppender: blocks?.length
			? undefined
			: InnerBlocks.ButtonBlockAppender,
	} );

	const handleEditOriginal = () => {
		onNavigateToEntityRecord!( {
			postId: ref!,
			postType: 'wp_block',
		} );
	};

	const resetContent = () => {
		if ( content ) {
			// Make sure any previous changes are persisted before resetting.
			__unstableMarkLastChangeAsPersistent();
			setAttributes( { content: undefined } );
		}
	};

	let children = null;

	if ( isMissing ) {
		children = (
			<Warning>
				{ __( 'Block has been deleted or is unavailable.' ) }
			</Warning>
		);
	}

	if ( isResolving ) {
		children = (
			<Placeholder>
				<WCSpinner />
			</Placeholder>
		);
	}

	return (
		<>
			{ ! isResolving && ! isMissing && (
				<>
					<EditOriginalInspectorButton
						clientId={ clientId }
						postType="wp_block"
						postId={ ref }
					/>
					<ReusableBlockControl
						recordId={ ref }
						canOverrideBlocks={ canOverrideBlocks }
						hasContent={ !! content }
						handleEditOriginal={
							onNavigateToEntityRecord
								? handleEditOriginal
								: undefined
						}
						resetContent={ resetContent }
					/>
				</>
			) }

			{ children === null ? (
				<div { ...innerBlocksProps } />
			) : (
				<div { ...blockProps }>{ children }</div>
			) }
		</>
	);
}
