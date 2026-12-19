import { lazy, Suspense } from '@wordpress/element';
import type { TemplatePart, ActionScriptParts } from '../../shared/types';

// Reads `wp.patterns` when it loads, so it is loaded only once the modal opens.
const DuplicateTemplatePartModal = lazy( () => import( './modal' ) );

/**
 * This action is used to duplicate a template part.
 */
const duplicateTemplatePart: ActionScriptParts< TemplatePart > = {
	isEligible: ( item ) => item.type === 'wp_template_part',
	RenderModal: ( props ) => (
		<Suspense fallback={ null }>
			<DuplicateTemplatePartModal { ...props } />
		</Suspense>
	),
};
/**
 * The JavaScript parts of the duplicate action for TemplatePart; its data is in
 * `action.php`.
 */
export default duplicateTemplatePart;
