import { useSelect } from '@wordpress/data';
import { _x } from '@wordpress/i18n';
import BlockPopoverInbetween from '../block-popover/inbetween';
import Inserter from '../inserter';
import { onlyPatternsKey } from '../inserter/only-patterns-key';
import ZoomOutModeInserterButton from './zoom-out-mode-inserter-button';
import useIsUnderBlockToolbar from './use-is-under-block-toolbar';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';

function SideButton( {
	onToggle,
	isOpen,
	label,
}: {
	onToggle: () => void;
	isOpen?: boolean;
	label: string;
} ) {
	const [ ref, isCovered ] = useIsUnderBlockToolbar();
	return (
		<ZoomOutModeInserterButton
			ref={ ref }
			onClick={ onToggle }
			isExpanded={ isOpen }
			// The toolbar takes precedence, unless this button is in use.
			isHidden={ isCovered && ! isOpen }
			label={ label }
		/>
	);
}

/**
 * POC: while a pattern, or a block inside it, is selected, shows an "Add
 * pattern" button centered on the top and bottom edges of the pattern. Each
 * opens a quick inserter of patterns and the chosen one is inserted on that
 * side of the current one.
 */
function SectionPatternInserter() {
	const { sectionClientId, rootClientId, nextClientId } = useSelect(
		( select ) => {
			const {
				getBlockRootClientId,
				getBlockOrder,
				getBlockEditingMode,
				getTemplateLock,
				getSelectedPatternSection,
				getSettings,
				isTyping,
			} = unlock( select( blockEditorStore ) );
			const section = getSelectedPatternSection();
			// Same as the other in-canvas inserters: not while typing, and
			// not in Distraction free.
			if ( ! section || isTyping() || getSettings().isDistractionFree ) {
				return {};
			}

			const root = getBlockRootClientId( section ) ?? '';
			if (
				getTemplateLock( root ) ||
				getBlockEditingMode( root ) === 'disabled'
			) {
				return {};
			}

			const order = getBlockOrder( root );
			return {
				sectionClientId: section,
				rootClientId: root,
				nextClientId: order[ order.indexOf( section ) + 1 ],
			};
		},
		[]
	);

	if ( ! sectionClientId ) {
		return null;
	}

	const sides = [
		{
			side: 'before',
			// Anchoring to one block only puts the button on that edge of
			// it, not in the middle of the gap to its neighbor.
			anchor: {
				previousClientId: undefined,
				nextClientId: sectionClientId,
			},
			insertBeforeClientId: sectionClientId,
			// Each quick inserter opens over the pattern.
			position: 'bottom center' as const,
			label: _x(
				'Add pattern before',
				'Generic label for pattern inserter button'
			),
		},
		{
			side: 'after',
			anchor: {
				previousClientId: sectionClientId,
				nextClientId: undefined,
			},
			insertBeforeClientId: nextClientId,
			position: 'top center' as const,
			label: _x(
				'Add pattern after',
				'Generic label for pattern inserter button'
			),
		},
	];

	return sides.map(
		( { side, anchor, insertBeforeClientId, position, label } ) => (
			<BlockPopoverInbetween
				key={ side }
				previousClientId={ anchor.previousClientId! }
				nextClientId={ anchor.nextClientId! }
			>
				<Inserter
					position={ position }
					rootClientId={ rootClientId }
					clientId={ insertBeforeClientId }
					isAppender={ ! insertBeforeClientId }
					{ ...{ [ onlyPatternsKey ]: true } }
					__experimentalIsQuick
					renderToggle={ ( { onToggle, isOpen } ) => (
						<SideButton
							onToggle={ onToggle }
							isOpen={ isOpen }
							label={ label }
						/>
					) }
				/>
			</BlockPopoverInbetween>
		)
	);
}

export default SectionPatternInserter;
