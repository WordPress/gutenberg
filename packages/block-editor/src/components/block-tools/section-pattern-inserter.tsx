import { useSelect, useDispatch } from '@wordpress/data';
import { useState } from '@wordpress/element';
import BlockPopoverInbetween from '../block-popover/inbetween';
import PatternsExplorerModal from '../inserter/block-patterns-explorer';
import { usePatternCategories } from '../inserter/block-patterns-tab/use-pattern-categories';
import { allPatternsCategory } from '../inserter/block-patterns-tab/utils';
import ZoomOutModeInserterButton from './zoom-out-mode-inserter-button';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';

interface InsertionTarget {
	rootClientId: string;
	insertionIndex: number;
}

function PatternsModal( {
	rootClientId,
	insertionIndex,
	onClose,
}: InsertionTarget & { onClose: () => void } ) {
	const categories = usePatternCategories( rootClientId );
	return (
		<PatternsExplorerModal
			initialCategory={
				categories.find(
					( { name } ) => name === allPatternsCategory.name
				) ?? categories[ 0 ]
			}
			patternCategories={ categories }
			rootClientId={ rootClientId }
			insertionIndex={ insertionIndex }
			onModalClose={ onClose }
		/>
	);
}

/**
 * POC: while a pattern, or a block inside it, is selected, shows the same
 * "Add pattern" button as zoomed out mode right below the pattern. The button
 * opens the patterns modal and the chosen pattern is inserted after the
 * current one.
 */
function SectionPatternInserter() {
	const [ insertionTarget, setInsertionTarget ] =
		useState< InsertionTarget | null >( null );
	const { sectionClientId, rootClientId, insertionIndex, nextClientId } =
		useSelect( ( select ) => {
			const {
				getBlockRootClientId,
				getBlockOrder,
				getBlockEditingMode,
				getTemplateLock,
				getSelectedPatternSection,
			} = unlock( select( blockEditorStore ) );
			const section = getSelectedPatternSection();
			if ( ! section ) {
				return {};
			}

			const root = getBlockRootClientId( section ) ?? '';
			if (
				getTemplateLock( root ) ||
				getBlockEditingMode( root ) === 'disabled'
			) {
				return {};
			}

			const order = getBlockOrder( root );
			const index = order.indexOf( section );
			return {
				sectionClientId: section,
				rootClientId: root,
				insertionIndex: index + 1,
				nextClientId: order[ index + 1 ],
			};
		}, [] );
	const { selectBlock } = useDispatch( blockEditorStore );

	return (
		<>
			{ !! sectionClientId && ! insertionTarget && (
				<BlockPopoverInbetween
					previousClientId={ sectionClientId }
					nextClientId={ nextClientId }
				>
					<ZoomOutModeInserterButton
						onClick={ () => {
							// Selecting the pattern keeps an empty paragraph
							// inside it from being replaced by the new one.
							selectBlock( sectionClientId );
							setInsertionTarget( {
								rootClientId,
								insertionIndex,
							} );
						} }
					/>
				</BlockPopoverInbetween>
			) }
			{ insertionTarget && (
				<PatternsModal
					{ ...insertionTarget }
					onClose={ () => setInsertionTarget( null ) }
				/>
			) }
		</>
	);
}

export default SectionPatternInserter;
