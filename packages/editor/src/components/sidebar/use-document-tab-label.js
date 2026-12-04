import { __, _x } from '@wordpress/i18n';
import { useSelect } from '@wordpress/data';
import { decodeEntities } from '@wordpress/html-entities';
import { store as editorStore } from '../../store';
import { unlock } from '../../lock-unlock';

/**
 * Returns the label of the settings sidebar's document tab: the post type's
 * name, or "Revision" while browsing revisions.
 *
 * @return {string} The tab label.
 */
export default function useDocumentTabLabel() {
	const { postTypeLabel, isRevisionsMode } = useSelect( ( select ) => {
		const { getPostTypeLabel } = select( editorStore );
		const { isRevisionsMode: _isRevisionsMode } = unlock(
			select( editorStore )
		);
		return {
			postTypeLabel: getPostTypeLabel(),
			isRevisionsMode: _isRevisionsMode(),
		};
	}, [] );

	if ( isRevisionsMode ) {
		return __( 'Revision' );
	}
	if ( postTypeLabel ) {
		return decodeEntities( postTypeLabel );
	}
	// translators: Default label for the Document sidebar tab, not selected.
	return _x( 'Document', 'noun, panel' );
}
