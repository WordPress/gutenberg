/**
 * "Add section" buttons above and below the section that holds the selection,
 * when the editor isn't zoomed out. Each one opens the inline section picker
 * in place of the buttons, in a gap between the sections. Zoomed out,
 * `ZoomOutModeInserters` opens it instead.
 *
 * Behind the "Inline section picker" experiment.
 */
import { Button } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { plus } from '@wordpress/icons';
import BlockPopoverInbetween from '../block-popover/inbetween';
import InlineSectionPicker from './inline-section-picker';
import { useOpenPatternsInserter } from './use-open-patterns-inserter';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';
import type { ContentRef } from './types';

function AddSectionButton( {
	previousClientId,
	nextClientId,
	onClick,
}: {
	previousClientId?: string;
	nextClientId?: string;
	onClick: () => void;
} ) {
	return (
		<BlockPopoverInbetween
			previousClientId={ previousClientId }
			nextClientId={ nextClientId }
		>
			<Button
				className="block-editor-button-pattern-inserter__button block-editor-block-tools__section-inserter-button"
				icon={ plus }
				onClick={ onClick }
				size="compact"
				variant="primary"
			>
				{ __( 'Add section' ) }
			</Button>
		</BlockPopoverInbetween>
	);
}

export default function SectionInserters( {
	__unstableContentRef,
}: {
	__unstableContentRef?: ContentRef;
} ) {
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
	// Where the picker is open, if it is: the section it opened from and the
	// index the new section goes at. Kept with the section, so it closes
	// when another section is picked.
	const [ picker, setPicker ] = useState< {
		clientId: string;
		index: number;
	} | null >( null );
	const openPatternsInserter = useOpenPatternsInserter();

	if ( ! sectionClientId ) {
		return null;
	}

	const index = sectionOrder.indexOf( sectionClientId );

	const pickerIndex =
		picker && picker.clientId === sectionClientId ? picker.index : null;

	if ( pickerIndex !== null ) {
		return (
			<InlineSectionPicker
				contentRef={ __unstableContentRef }
				insertionIndex={ pickerIndex }
				nextClientId={ sectionOrder[ pickerIndex ] }
				onClose={ () => setPicker( null ) }
				onViewAll={ () => {
					setPicker( null );
					openPatternsInserter( sectionRootClientId, pickerIndex );
				} }
				previousClientId={ sectionOrder[ pickerIndex - 1 ] }
				rootClientId={ sectionRootClientId }
			/>
		);
	}

	return (
		<>
			<AddSectionButton
				nextClientId={ sectionClientId }
				onClick={ () =>
					setPicker( { clientId: sectionClientId, index } )
				}
				previousClientId={ sectionOrder[ index - 1 ] }
			/>
			<AddSectionButton
				nextClientId={ sectionOrder[ index + 1 ] }
				onClick={ () =>
					setPicker( { clientId: sectionClientId, index: index + 1 } )
				}
				previousClientId={ sectionClientId }
			/>
		</>
	);
}
