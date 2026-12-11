import { useState } from '@wordpress/element';
import { Button as WCButton } from '@wordpress/components';
import { Spinner } from '@wordpress/ui';
import { useSelect } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import PatternsExplorerModal from '../block-patterns-explorer';
import PatternsGrid from './patterns-grid';
import { usePatternCategories } from './use-pattern-categories';
import InserterNoResults from '../no-results';
import { store as blockEditorStore } from '../../../store';
import { unlock } from '../../../lock-unlock';
import type { BlockPatternsTabProps } from '../types';

/**
 * The inserter's Patterns tab: one sidebar with a search, the filters (source,
 * category and, for the site's own patterns, type) and the patterns they
 * leave, in two columns and in one group per category. It browses like the
 * Media tab. The patterns explorer, behind the button that closes the tab,
 * has more room to browse them in.
 */
function BlockPatternsTab( {
	selectedCategory,
	onInsert,
	rootClientId,
}: BlockPatternsTabProps ) {
	const [ showPatternsExplorer, setShowPatternsExplorer ] = useState( false );

	// The categories are the headers of the list here, not buttons to pick
	// from, so their number isn't announced.
	const categories = usePatternCategories( rootClientId, 'all', false );

	const isResolvingPatterns = useSelect(
		( select ) =>
			unlock( select( blockEditorStore ) ).isResolvingPatterns(),
		[]
	);

	if ( ! categories.length ) {
		return isResolvingPatterns ? (
			<div className="block-editor-inserter__patterns-loading">
				<Spinner />
			</div>
		) : (
			<InserterNoResults />
		);
	}

	return (
		<>
			<PatternsGrid
				categories={ categories }
				onInsert={ onInsert }
				rootClientId={ rootClientId }
				footer={
					<WCButton
						__next40pxDefaultSize
						className="block-editor-inserter__patterns-explore-button"
						onClick={ () => setShowPatternsExplorer( true ) }
						variant="secondary"
					>
						{ __( 'Explore all patterns' ) }
					</WCButton>
				}
			/>
			{ showPatternsExplorer && (
				<PatternsExplorerModal
					initialCategory={ selectedCategory }
					patternCategories={ categories }
					onModalClose={ () => setShowPatternsExplorer( false ) }
					rootClientId={ rootClientId }
				/>
			) }
		</>
	);
}

export default BlockPatternsTab;
