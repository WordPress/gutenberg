/**
 * "Add section" buttons above and below the section that holds the selection,
 * when the editor isn't zoomed out, each opening the inline section picker
 * for that place. Zoomed out, `ZoomOutModeInserters` opens it instead.
 *
 * Behind the "Inline section picker" experiment.
 */
import { Button } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { plus } from '@wordpress/icons';
import BlockPopoverInbetween from '../block-popover/inbetween';
import SectionPickerDropdown from './section-picker-dropdown';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';

function AddSectionButton( {
	rootClientId,
	insertionIndex,
	previousClientId,
	nextClientId,
}: {
	rootClientId: string | null | undefined;
	insertionIndex: number;
	previousClientId?: string;
	nextClientId?: string;
} ) {
	return (
		<BlockPopoverInbetween
			previousClientId={ previousClientId }
			nextClientId={ nextClientId }
		>
			<SectionPickerDropdown
				insertionIndex={ insertionIndex }
				renderToggle={ ( { isOpen, onToggle } ) => (
					<Button
						aria-expanded={ isOpen }
						className="block-editor-button-pattern-inserter__button block-editor-block-tools__section-inserter-button"
						icon={ plus }
						isPressed={ isOpen }
						onClick={ onToggle }
						size="compact"
						variant="primary"
					>
						{ __( 'Add section' ) }
					</Button>
				) }
				rootClientId={ rootClientId }
			/>
		</BlockPopoverInbetween>
	);
}

export default function SectionInserters() {
	const { sectionRootClientId, sectionOrder, sectionClientId } = useSelect(
		( select ) => {
			const {
				getBlockOrder,
				getBlockParents,
				getSectionRootClientId,
				getSelectedBlockClientId,
			} = unlock( select( blockEditorStore ) );
			const root = getSectionRootClientId();
			const order: string[] = getBlockOrder( root );
			const selected = getSelectedBlockClientId();
			// The selected block, or the ancestor of it that is a section.
			const section = selected
				? [ ...getBlockParents( selected ), selected ].find(
						( clientId ) => order.includes( clientId )
					)
				: undefined;

			return {
				sectionRootClientId: root,
				sectionOrder: order,
				sectionClientId: section,
			};
		},
		[]
	);

	if ( ! sectionClientId ) {
		return null;
	}

	const index = sectionOrder.indexOf( sectionClientId );

	return (
		<>
			<AddSectionButton
				// A new place for the section starts closed.
				key={ `before-${ sectionClientId }` }
				insertionIndex={ index }
				nextClientId={ sectionClientId }
				previousClientId={ sectionOrder[ index - 1 ] }
				rootClientId={ sectionRootClientId }
			/>
			<AddSectionButton
				key={ `after-${ sectionClientId }` }
				insertionIndex={ index + 1 }
				nextClientId={ sectionOrder[ index + 1 ] }
				previousClientId={ sectionClientId }
				rootClientId={ sectionRootClientId }
			/>
		</>
	);
}
