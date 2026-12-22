import PatternsExplorerModal from './block-patterns-explorer';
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
	return (
		<PatternsExplorerModal
			initialCategory={ allPatternsCategory }
			rootClientId={ rootClientId }
			insertionIndex={ insertionIndex }
			onModalClose={ onClose }
		/>
	);
}
