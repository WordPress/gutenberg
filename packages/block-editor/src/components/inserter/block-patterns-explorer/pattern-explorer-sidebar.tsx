import {
	__experimentalItemGroup as ItemGroup,
	__experimentalItem as Item,
} from '@wordpress/components';
import { useId } from '@wordpress/element';
import { __, _x } from '@wordpress/i18n';
import { Stack, Text } from '@wordpress/ui';
import type {
	PatternExplorerGroupItem,
	PatternExplorerSidebarProps,
} from '../types';

/**
 * One group of the left column: a label and the choices under it, each with
 * the number of patterns it leaves. One choice is current at a time, and the
 * first one stands for all of them.
 */
function PatternExplorerGroup( {
	label,
	items,
	value,
	onChange,
}: {
	label: string;
	items: PatternExplorerGroupItem[];
	value: string | undefined;
	onChange: ( value: string | undefined ) => void;
} ) {
	const labelId = useId();
	return (
		<Stack
			direction="column"
			gap="xs"
			role="group"
			aria-labelledby={ labelId }
		>
			<Text
				id={ labelId }
				variant="heading-sm"
				render={ <h2 /> }
				className="block-editor-block-patterns-explorer__group-label"
			>
				{ label }
			</Text>
			<ItemGroup>
				{ items.map( ( item ) => (
					<Item
						key={ item.value ?? '' }
						className="block-editor-block-patterns-explorer__item"
						aria-current={
							item.value === value ? 'true' : undefined
						}
						onClick={ () => onChange( item.value ) }
					>
						<Stack direction="row" justify="space-between" gap="md">
							<span>{ item.label }</span>
							<span className="block-editor-block-patterns-explorer__count">
								{ item.count }
							</span>
						</Stack>
					</Item>
				) ) }
			</ItemGroup>
		</Stack>
	);
}

/**
 * The left column of the patterns explorer: the sources and the categories,
 * each a group that is always in view, so moving from one to another takes a
 * single click.
 */
function PatternExplorerSidebar( {
	sources,
	source,
	onChangeSource,
	categories,
	category,
	onChangeCategory,
}: PatternExplorerSidebarProps ) {
	return (
		<Stack
			direction="column"
			gap="xl"
			className="block-editor-block-patterns-explorer__sidebar"
		>
			<PatternExplorerGroup
				label={ _x( 'Source', 'patterns' ) }
				items={ sources }
				value={ source }
				onChange={ onChangeSource }
			/>
			<PatternExplorerGroup
				label={ __( 'Category' ) }
				items={ categories }
				value={ category }
				onChange={ onChangeCategory }
			/>
		</Stack>
	);
}

export default PatternExplorerSidebar;
