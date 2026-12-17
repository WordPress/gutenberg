import type { WpTemplatePart } from '@wordpress/core-data';
import { privateApis as patternsPrivateApis } from '@wordpress/patterns';
import { useNavigate } from '@wordpress/route';
import { unlock } from '@wordpress/routes-lock-unlock';

const { CreateTemplatePartModal } = unlock( patternsPrivateApis );

/**
 * Asks for a new template part's name and area, creates it, and opens it in
 * the editor, as the list route's Add button does.
 *
 * @param props         Component props.
 * @param props.onClose Closes the modal.
 */
export function AddModal( { onClose }: { onClose: () => void } ) {
	const navigate = useNavigate();
	return (
		<CreateTemplatePartModal
			closeModal={ onClose }
			blocks={ [] }
			onCreate={ ( templatePart: WpTemplatePart ) => {
				onClose();
				navigate( {
					to: `/types/wp_template_part/edit/${ encodeURIComponent(
						templatePart.id
					) }`,
				} );
			} }
			onError={ onClose }
			defaultArea="uncategorized"
		/>
	);
}
