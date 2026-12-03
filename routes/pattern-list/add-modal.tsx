import { privateApis as patternPrivateApis } from '@wordpress/patterns';
import { useNavigate } from '@wordpress/route';
import { unlock } from '@wordpress/routes-lock-unlock';
import type { NormalizedPattern } from './use-patterns';

const { CreatePatternModal } = unlock( patternPrivateApis );

/**
 * Asks for a new pattern's name, categories and sync status, creates it, and
 * opens it in the editor, as the list route's Add button does.
 *
 * @param props         Component props.
 * @param props.onClose Closes the modal.
 */
export function AddModal( { onClose }: { onClose: () => void } ) {
	const navigate = useNavigate();
	return (
		<CreatePatternModal
			onClose={ onClose }
			onSuccess={ ( { pattern }: { pattern: NormalizedPattern } ) => {
				onClose();
				navigate( {
					to: `/types/wp_block/edit/${ encodeURIComponent(
						pattern.id
					) }`,
				} );
			} }
			content={ [] }
		/>
	);
}
