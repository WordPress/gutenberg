import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { store as editorStore } from '../../store';
import PageAttributesCheck from './check';
import { ParentRow } from './parent';

const PANEL_NAME = 'page-attributes';

function AttributesPanel() {
	const { isEnabled, postType } = useSelect( ( select ) => {
		const { getEditedPostAttribute, isEditorPanelEnabled } =
			select( editorStore );
		const { getPostType } = select( coreStore );
		const postTypeSlug = getEditedPostAttribute( 'type' ) as
			string | undefined;
		return {
			isEnabled: isEditorPanelEnabled( PANEL_NAME ),
			postType: postTypeSlug
				? ( getPostType( postTypeSlug ) as
						{ hierarchical?: boolean } | undefined )
				: undefined,
		};
	}, [] );

	if ( ! isEnabled || ! postType?.hierarchical ) {
		return null;
	}

	return <ParentRow />;
}

/**
 * Renders the Page Attributes Panel component.
 *
 * @return The rendered component.
 */
export default function PageAttributesPanel() {
	return (
		<PageAttributesCheck>
			<AttributesPanel />
		</PageAttributesCheck>
	);
}
