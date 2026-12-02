import clsx from 'clsx';
import { useSelect, useDispatch } from '@wordpress/data';
import { useRef, useMemo, useCallback } from '@wordpress/element';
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
import {
	getBlockBindingsSource,
	parse,
	__unstableSerializeAndClean,
} from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { unlock } from '../lock-unlock';
import EditOriginalInspectorButton from '../utils/edit-original-inspector-button';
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
	isEditingSource,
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
							{ isEditingSource
								? __( 'Exit pattern' )
								: __( 'Edit original' ) }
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

	const { __unstableMarkLastChangeAsPersistent } =
		useDispatch( blockEditorStore );
	const { editContentOnlySection, stopEditingContentOnlySection } = unlock(
		useDispatch( blockEditorStore )
	);
	const { editEntityRecord } = useDispatch( coreStore );

	/*
	 * A synced pattern on a page is edited in place, as a global element: the
	 * page steps back and the pattern's own source is what changes. Where it
	 * cannot be — inside another synced pattern, say — "Edit original" still
	 * opens it in its own editor. Either way, only for a user who can change
	 * the pattern's source.
	 */
	const { isEditingSource, canIsolateInPlace } = useSelect(
		( select ) => {
			const { isSectionBlock, getEditedContentOnlySection } = unlock(
				select( blockEditorStore )
			);
			const _isEditingSource = getEditedContentOnlySection() === clientId;
			const canUserEditSource =
				!! ref &&
				!! select( coreStore ).canUser( 'update', {
					kind: 'postType',
					name: 'wp_block',
					id: ref,
				} );
			return {
				isEditingSource: _isEditingSource,
				// A section stops counting as one while it is being edited.
				canIsolateInPlace:
					canUserEditSource &&
					( _isEditingSource || isSectionBlock( clientId ) ),
			};
		},
		[ clientId, ref ]
	);

	// Editing the source needs the pattern's editable record, which the
	// record selection above then prefers.
	useSelect(
		( select ) => {
			if ( isEditingSource && ref ) {
				select( coreStore ).getEditedEntityRecord(
					'postType',
					'wp_block',
					ref
				);
			}
		},
		[ isEditingSource, ref ]
	);

	/*
	 * While its source is being edited, changes to the pattern's blocks are
	 * changes to the pattern itself, as when it is open in its own editor.
	 * Otherwise they go nowhere: an instance only changes through overrides.
	 */
	const onSourceInput = useCallback(
		(
			newBlocks: Block[],
			{ selection, ...rest }: Record< string, unknown > = {}
		) => {
			editEntityRecord(
				'postType',
				'wp_block',
				ref!,
				{ selection, blocks: newBlocks },
				{ isCached: true, ...rest }
			);
		},
		[ ref, editEntityRecord ]
	);
	const onSourceChange = useCallback(
		(
			newBlocks: Block[],
			{ selection, ...rest }: Record< string, unknown > = {}
		) => {
			editEntityRecord(
				'postType',
				'wp_block',
				ref!,
				{
					selection,
					blocks: newBlocks,
					content: ( {
						blocks: blocksForSerialization = [],
					}: {
						blocks?: Block[];
					} ) =>
						__unstableSerializeAndClean( blocksForSerialization ),
				},
				{ isCached: false, ...rest }
			);
		},
		[ ref, editEntityRecord ]
	);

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
		// The block editor leaves a synced pattern's double-click to it, since
		// only it knows whether the user may edit the source.
		onDoubleClick:
			canIsolateInPlace && ! isEditingSource
				? ( event: React.MouseEvent ) => {
						event.preventDefault();
						editContentOnlySection( clientId );
					}
				: undefined,
	} );

	const innerBlocksProps = useInnerBlocksProps( blockProps, {
		layout,
		value: blocks,
		onInput: isEditingSource ? onSourceInput : NOOP,
		onChange: isEditingSource ? onSourceChange : NOOP,
		renderAppender: blocks?.length
			? undefined
			: InnerBlocks.ButtonBlockAppender,
	} );

	const handleEditOriginal = () => {
		if ( isEditingSource ) {
			stopEditingContentOnlySection();
			return;
		}
		if ( canIsolateInPlace ) {
			editContentOnlySection( clientId );
			return;
		}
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
					{ /*
					 * Where the pattern is edited in place, the toolbar's
					 * Edit original does that, and a second way in from the
					 * inspector that opens another editor would compete with
					 * it. While it is being edited, the same toolbar button is
					 * the way out, as well as the bar above it.
					 */ }
					{ ! canIsolateInPlace && (
						<EditOriginalInspectorButton
							clientId={ clientId }
							postType="wp_block"
							postId={ ref }
						/>
					) }
					<ReusableBlockControl
						recordId={ ref }
						canOverrideBlocks={ canOverrideBlocks }
						hasContent={ !! content }
						handleEditOriginal={
							canIsolateInPlace || onNavigateToEntityRecord
								? handleEditOriginal
								: undefined
						}
						isEditingSource={ isEditingSource }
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
