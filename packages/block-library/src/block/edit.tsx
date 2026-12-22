import clsx from 'clsx';
import { useSelect, useDispatch } from '@wordpress/data';
import { useRef, useMemo } from '@wordpress/element';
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
	useBlockEditingMode,
} from '@wordpress/block-editor';
import { privateApis as patternsPrivateApis } from '@wordpress/patterns';
import { getBlockBindingsSource, parse } from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { unlock } from '../lock-unlock';
import EditOriginalInspectorButton from '../utils/edit-original-inspector-button';
import type {
	PatternRecord,
	ReusableBlockControlProps,
	ReusableBlockEditProps,
} from './types';

const { useLayoutClasses, GlobalElementOverlay } = unlock(
	blockEditorPrivateApis
);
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

/**
 * Whether any of a synced pattern's blocks is bound to a source, such as
 * pattern overrides or post meta. The editor lets those be edited from the
 * instance on the page; the rest of the pattern only from its own editor.
 *
 * @param blocks The pattern's blocks.
 * @return Whether any of them has a binding.
 */
function hasBoundBlocks( blocks?: Block[] ): boolean {
	return !! blocks?.some(
		( block ) =>
			Object.keys(
				(
					block.attributes?.metadata as
						{ bindings?: Record< string, unknown > } | undefined
				 )?.bindings ?? {}
			).length > 0 || hasBoundBlocks( block.innerBlocks )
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

	const { __unstableMarkLastChangeAsPersistent } =
		useDispatch( blockEditorStore );

	const {
		onNavigateToEntityRecord,
		canUserEdit,
		hasPatternOverridesSource,
		supportedBlockTypesRaw,
	} = useSelect(
		( select ) => {
			const { getSettings } = select( blockEditorStore );
			// For editing link to the site editor if the theme and user permissions support it.
			return {
				onNavigateToEntityRecord:
					getSettings().onNavigateToEntityRecord,
				canUserEdit:
					!! ref &&
					!! select( coreStore ).canUser( 'update', {
						kind: 'postType',
						name: 'wp_block',
						id: ref,
					} ),
				hasPatternOverridesSource: !! getBlockBindingsSource(
					'core/pattern-overrides'
				),
				supportedBlockTypesRaw:
					getSettings()
						.__experimentalBlockBindingsSupportedAttributes ||
					EMPTY_OBJECT,
			};
		},
		[ ref ]
	);
	const blockEditingMode = useBlockEditingMode();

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
		value: blocks,
		onInput: NOOP,
		onChange: NOOP,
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

	const hasBound = useMemo( () => hasBoundBlocks( blocks ), [ blocks ] );

	/*
	 * The pattern is a global element: it opens in its own editor from the
	 * button laid over it, which takes the place of the toolbar's "Edit
	 * original". The rest of its toolbar stays, since moving, detaching and
	 * removing it are still the page's to do.
	 *
	 * A pattern with bound blocks, such as overrides, is partly edited here,
	 * on the page, and a button over it would stand in the way of that. It
	 * keeps "Edit original" in its toolbar instead.
	 */
	const hasOverlay =
		! isResolving &&
		! isMissing &&
		! hasBound &&
		canUserEdit &&
		!! onNavigateToEntityRecord &&
		blockEditingMode !== 'disabled';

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
						label={ hasOverlay ? __( 'Edit pattern' ) : undefined }
					/>
					<ReusableBlockControl
						recordId={ ref }
						canOverrideBlocks={ canOverrideBlocks }
						hasContent={ !! content }
						handleEditOriginal={
							onNavigateToEntityRecord && ! hasOverlay
								? handleEditOriginal
								: undefined
						}
						resetContent={ resetContent }
					/>
				</>
			) }

			{ children === null ? (
				<div { ...innerBlocksProps }>
					{ innerBlocksProps.children }
					{ hasOverlay && (
						<GlobalElementOverlay
							label={ __( 'Edit pattern' ) }
							onEdit={ handleEditOriginal }
						/>
					) }
				</div>
			) : (
				<div { ...blockProps }>{ children }</div>
			) }
		</>
	);
}
