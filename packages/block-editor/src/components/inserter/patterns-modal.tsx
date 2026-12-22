import PatternsExplorerModal from './block-patterns-explorer';
import { usePatternCategories } from './block-patterns-tab/use-pattern-categories';
import { allPatternsCategory } from './block-patterns-tab/utils';

/**
 * The patterns modal, opened on all patterns.
 */
export default function PatternsModal( {
	rootClientId,
	insertionIndex,
	onClose,
}: {
	rootClientId: string;
	insertionIndex: number;
	onClose: () => void;
} ) {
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
