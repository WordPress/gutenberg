import type { ForwardedRef, ReactElement, RefAttributes } from 'react';
import type { Block } from '@wordpress/blocks';
import clsx from 'clsx';
import { cloneBlock } from '@wordpress/blocks';
import {
	useCallback,
	useEffect,
	useState,
	forwardRef,
	useMemo,
	useRef,
} from '@wordpress/element';
import {
	Composite,
	__experimentalHStack as HStack,
} from '@wordpress/components';
import { VisuallyHidden, Text, Tooltip } from '@wordpress/ui';
import { useInstanceId, useMergeRefs, useRefEffect } from '@wordpress/compose';
import { __ } from '@wordpress/i18n';
import { Icon, symbol } from '@wordpress/icons';
import BlockPreview from '../block-preview';
import InserterDraggableBlocks from '../inserter-draggable-blocks';
import BlockPatternsPaging from '../block-patterns-paging';
import { INSERTER_PATTERN_TYPES } from '../inserter/block-patterns-tab/utils';
import type {
	BlockPatternProps,
	BlockPatternsListPattern,
	BlockPatternsListProps,
	WithToolTipProps,
} from './types';

const WithToolTip = ( { showTooltip, title, children }: WithToolTipProps ) => {
	if ( showTooltip ) {
		return (
			<Tooltip.Root>
				<Tooltip.Trigger render={ children } />
				<Tooltip.Popup>{ title }</Tooltip.Popup>
			</Tooltip.Root>
		);
	}
	return <>{ children }</>;
};

function BlockPattern< P extends BlockPatternsListPattern >( {
	id,
	isDraggable,
	pattern,
	onClick,
	onHover,
	showTitlesAsTooltip,
	category,
	isSelected,
	observeVisibility,
}: BlockPatternProps< P > ) {
	const [ isDragging, setIsDragging ] = useState( false );
	const [ isVisible, setIsVisible ] = useState( ! observeVisibility );
	const lastPreviewHeightRef = useRef< number | undefined >( undefined );
	const { blocks, viewportWidth } = pattern;
	const instanceId = useInstanceId( BlockPattern );
	const descriptionId = `block-editor-block-patterns-list__item-description-${ instanceId }`;
	const isUserPattern = pattern.type === INSERTER_PATTERN_TYPES.user;

	const visibilityRef = useRefEffect< HTMLDivElement >(
		( node ) => {
			if ( ! observeVisibility ) {
				return;
			}
			return observeVisibility( node, ( isIntersecting ) => {
				if ( ! isIntersecting ) {
					const previewContainer = node.querySelector(
						'.block-editor-block-preview__container'
					);
					if ( previewContainer ) {
						const { height } =
							previewContainer.getBoundingClientRect();
						if ( height > 0 ) {
							lastPreviewHeightRef.current = height;
						}
					}
				}
				setIsVisible( isIntersecting );
			} );
		},
		[ observeVisibility ]
	);

	// When we have a selected category and the pattern is draggable, we need to update the
	// pattern's categories in metadata to only contain the selected category, and pass this to
	// InserterDraggableBlocks component. We do that because we use this information for pattern
	// shuffling and it makes more sense to show only the ones from the initially selected category during insertion.
	const patternBlocks = useMemo( () => {
		if ( ! category || ! isDraggable ) {
			return blocks;
		}
		return ( blocks ?? [] ).map( ( block ) => {
			const clonedBlock = cloneBlock( block );
			// The metadata attribute holds the pattern categories.
			const metadata = clonedBlock.attributes.metadata as
				{ categories?: string[] } | undefined;
			if ( metadata?.categories?.includes( category ) ) {
				metadata.categories = [ category ];
			}
			return clonedBlock;
		} );
	}, [ blocks, isDraggable, category ] );

	return (
		<InserterDraggableBlocks
			isEnabled={ isDraggable }
			blocks={ patternBlocks }
			pattern={ pattern }
		>
			{ ( { draggable, onDragStart, onDragEnd } ) => (
				<div
					ref={ visibilityRef }
					className="block-editor-block-patterns-list__list-item"
					draggable={ draggable }
					onDragStart={ ( event ) => {
						setIsDragging( true );
						if ( onDragStart ) {
							onHover?.( null );
							onDragStart( event );
						}
					} }
					onDragEnd={ ( event ) => {
						setIsDragging( false );
						if ( onDragEnd ) {
							onDragEnd( event );
						}
					} }
				>
					<WithToolTip
						showTooltip={ showTitlesAsTooltip && ! isUserPattern }
						title={ pattern.title }
					>
						<Composite.Item
							render={
								<div
									role="option"
									aria-label={ pattern.title }
									aria-describedby={
										pattern.description
											? descriptionId
											: undefined
									}
									className={ clsx(
										'block-editor-block-patterns-list__item',
										{
											'block-editor-block-patterns-list__list-item-synced':
												pattern.type ===
													INSERTER_PATTERN_TYPES.user &&
												! pattern.syncStatus,
											'is-selected': isSelected,
										}
									) }
								/>
							}
							id={ id }
							onClick={ () => {
								onClick( pattern, blocks );
								onHover?.( null );
							} }
							onMouseEnter={ () => {
								if ( isDragging ) {
									return;
								}
								onHover?.( pattern );
							} }
							onMouseLeave={ () => onHover?.( null ) }
						>
							{ isVisible || isDragging ? (
								<BlockPreview.Async
									placeholder={
										<BlockPatternPlaceholder
											height={
												lastPreviewHeightRef.current
											}
										/>
									}
								>
									<BlockPreview
										blocks={ blocks }
										viewportWidth={ viewportWidth }
									/>
								</BlockPreview.Async>
							) : (
								<BlockPatternPlaceholder
									height={ lastPreviewHeightRef.current }
								/>
							) }
							{ ( ! showTitlesAsTooltip || isUserPattern ) && (
								<HStack
									className="block-editor-patterns__pattern-details"
									spacing={ 2 }
								>
									{ isUserPattern && ! pattern.syncStatus && (
										<div className="block-editor-patterns__pattern-icon-wrapper">
											<Icon
												className="block-editor-patterns__pattern-icon"
												icon={ symbol }
											/>
										</div>
									) }
									<Text
										render={ <div /> }
										className="block-editor-block-patterns-list__item-title"
										variant="body-sm"
									>
										{ pattern.title }
									</Text>
								</HStack>
							) }

							{ !! pattern.description && (
								<VisuallyHidden id={ descriptionId }>
									{ pattern.description }
								</VisuallyHidden>
							) }
						</Composite.Item>
					</WithToolTip>
				</div>
			) }
		</InserterDraggableBlocks>
	);
}

function BlockPatternPlaceholder( { height }: { height?: number } ) {
	return (
		<div
			className="block-editor-block-patterns-list__item is-placeholder"
			style={ height ? { height, minHeight: 0 } : undefined }
		/>
	);
}

function findScrollContainer( element: HTMLElement | null ): Element | null {
	let current = element?.parentElement ?? null;
	while ( current ) {
		const { overflowY } = window.getComputedStyle( current );
		if (
			overflowY === 'auto' ||
			overflowY === 'scroll' ||
			overflowY === 'overlay'
		) {
			return current;
		}
		current = current.parentElement;
	}
	return null;
}

function BlockPatternsList< P extends BlockPatternsListPattern >(
	{
		isDraggable,
		blockPatterns,
		onHover,
		onClickPattern,
		orientation,
		category,
		label = __( 'Patterns' ),
		showTitlesAsTooltip,
		pagingProps,
		deferOffscreenPreviews = false,
	}: BlockPatternsListProps< P >,
	ref: ForwardedRef< HTMLDivElement >
) {
	const [ activeCompositeId, setActiveCompositeId ] = useState<
		string | null | undefined
	>( undefined );
	const [ activePattern, setActivePattern ] = useState< string | null >(
		null
	); // State to track active pattern
	const hasIntersectionObserver =
		deferOffscreenPreviews &&
		typeof window !== 'undefined' &&
		typeof window.IntersectionObserver === 'function';
	const visibilityCallbacksRef = useRef<
		Map< Element, ( isIntersecting: boolean ) => void >
	>( new Map() );
	const observerRef = useRef< IntersectionObserver | null >( null );
	const listRef = useRef< HTMLDivElement | null >( null );
	const mergedRef = useMergeRefs( [ ref, listRef ] );

	useEffect( () => {
		if ( ! hasIntersectionObserver ) {
			return;
		}
		const callbacks = visibilityCallbacksRef.current;
		const root = findScrollContainer( listRef.current );
		const observer = new window.IntersectionObserver(
			( entries ) => {
				for ( const entry of entries ) {
					callbacks.get( entry.target )?.( entry.isIntersecting );
				}
			},
			{ root, rootMargin: '200px 0px' }
		);
		observerRef.current = observer;
		for ( const element of callbacks.keys() ) {
			observer.observe( element );
		}
		return () => {
			observer.disconnect();
			observerRef.current = null;
		};
	}, [ hasIntersectionObserver ] );

	const observeVisibility = useCallback(
		(
			element: Element,
			onVisibilityChange: ( isIntersecting: boolean ) => void
		) => {
			const callbacks = visibilityCallbacksRef.current;
			callbacks.set( element, onVisibilityChange );
			observerRef.current?.observe( element );
			return () => {
				callbacks.delete( element );
				observerRef.current?.unobserve( element );
			};
		},
		[]
	);

	useEffect( () => {
		// Reset the active composite item whenever the available patterns change,
		// to make sure that Composite widget can receive focus correctly when its
		// composite items change. The first composite item will receive focus.
		const firstCompositeItemId = blockPatterns[ 0 ]?.name;
		setActiveCompositeId( firstCompositeItemId );
	}, [ blockPatterns ] );

	const handleClickPattern = ( pattern: P, blocks: Block[] ) => {
		setActivePattern( pattern.name );
		onClickPattern( pattern, blocks );
	};

	return (
		<Composite
			orientation={ orientation }
			activeId={ activeCompositeId }
			setActiveId={ setActiveCompositeId }
			role="listbox"
			className="block-editor-block-patterns-list"
			aria-label={ label }
			ref={ mergedRef }
		>
			{ blockPatterns.map( ( pattern ) => (
				<BlockPattern
					key={ pattern.name }
					id={ pattern.name }
					pattern={ pattern }
					onClick={ handleClickPattern }
					onHover={ onHover }
					isDraggable={ isDraggable }
					showTitlesAsTooltip={ showTitlesAsTooltip }
					category={ category }
					isSelected={
						!! activePattern && activePattern === pattern.name
					}
					observeVisibility={
						hasIntersectionObserver ? observeVisibility : undefined
					}
				/>
			) ) }
			{ pagingProps && <BlockPatternsPaging { ...pagingProps } /> }
		</Composite>
	);
}

// `forwardRef` drops the generic, so restore it for the callbacks.
export default forwardRef( BlockPatternsList ) as <
	P extends BlockPatternsListPattern,
>(
	props: BlockPatternsListProps< P > & RefAttributes< HTMLDivElement >
) => ReactElement;
