import { useId, useMemo } from '@wordpress/element';
import { __, _x } from '@wordpress/i18n';
import { Field, SelectControl, Stack, Tabs } from '@wordpress/ui';
import type { PatternExplorerSidebarProps } from '../types';

/**
 * The left column of the patterns explorer: a select for the source, and under
 * it the categories of that source, each with the number of patterns it
 * leaves. The select says what it is by its value ("All sources"), so its
 * label is left to screen readers and it starts the column, level with the
 * search field of the content area.
 *
 * The categories are the tabs of the explorer: one is selected at a time and
 * its patterns show in place, on the right. They are always in view, so moving
 * from one to another takes a single click.
 */
function PatternExplorerSidebar( {
	sources,
	source,
	onChangeSource,
	categories,
}: PatternExplorerSidebarProps ) {
	const categoryLabelId = useId();

	// The first choice stands for every source, and is the one the explorer
	// opens with.
	const sourceItems = useMemo(
		() => [ { value: null, label: __( 'All sources' ) }, ...sources ],
		[ sources ]
	);

	return (
		<Stack
			direction="column"
			gap="lg"
			className="block-editor-block-patterns-explorer__sidebar"
		>
			{ /* With a single source there is nothing to choose. */ }
			{ sources.length > 1 && (
				<SelectControl
					label={ _x( 'Source', 'patterns' ) }
					hideLabelFromVision
					items={ sourceItems }
					value={
						sourceItems.find(
							( item ) => item.value === ( source ?? null )
						) ?? null
					}
					onValueChange={ ( item ) =>
						onChangeSource( item?.value ?? undefined )
					}
				/>
			) }
			{ /* A label and what it names are as far apart as in a field. */ }
			<Stack direction="column" gap="sm">
				<Field.VisualLabel id={ categoryLabelId }>
					{ __( 'Category' ) }
				</Field.VisualLabel>
				<Tabs.List aria-labelledby={ categoryLabelId }>
					{ categories.map( ( { value, label, count } ) => (
						<Tabs.Tab key={ value } value={ value }>
							<span className="block-editor-block-patterns-explorer__category">
								{ label }
							</span>
							<span className="block-editor-block-patterns-explorer__count">
								{ count }
							</span>
						</Tabs.Tab>
					) ) }
				</Tabs.List>
			</Stack>
		</Stack>
	);
}

export default PatternExplorerSidebar;
