import { action } from 'storybook/actions';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { Fragment } from '@wordpress/element';
import { SearchableSelect } from '../';
import { Avatar } from '../../../../avatar';
import {
	GROUPED_ITEMS,
	type FixtureGroup,
	type FixtureItem,
} from '../../combobox/stories/fixtures';
import { ITEMS } from './fixtures';
import {
	HiddenGroupedResultCount,
	longLabelPopupItems,
	narrowContainerDecorator,
} from '../../../stories/shared';

const meta: Meta< typeof SearchableSelect > = {
	title: 'Components/@wordpress-ui/Form/Primitives/SearchableSelect',
	id: 'design-system-components-form-primitives-searchableselect',
	component: SearchableSelect,
	subcomponents: {
		'SearchableSelect.LoadingIndicator': SearchableSelect.LoadingIndicator,
		'SearchableSelect.Trigger': SearchableSelect.Trigger,
		'SearchableSelect.Group': SearchableSelect.Group,
		'SearchableSelect.GroupLabel': SearchableSelect.GroupLabel,
		'SearchableSelect.Separator': SearchableSelect.Separator,
		'SearchableSelect.Item': SearchableSelect.Item,
		'SearchableSelect.ItemLabel': SearchableSelect.ItemLabel,
		'SearchableSelect.ItemDescription': SearchableSelect.ItemDescription,
		'SearchableSelect.Collection': SearchableSelect.Collection,
	},
	argTypes: {
		items: { control: false },
		onValueChange: { action: fn() },
	},
	parameters: {
		componentStatus: {
			status: 'use-with-caution',
			whereUsed: 'global',
			notes: 'Not yet recommended for use alongside components from `@wordpress/components`, pending review of style consistency with `@wordpress/components`, overlays compatibility, and component set completeness. See [WordPress/gutenberg#76135](https://github.com/WordPress/gutenberg/issues/76135).',
		},
	},
};
export default meta;

type Story = StoryObj< typeof SearchableSelect >;

export const Default: Story = {
	args: {
		'aria-label': 'Fruit',
		items: ITEMS,
	},
};

/**
 * Item descriptions supplement each popup item and are not copied to the trigger.
 */
export const WithItemDescriptions: Story = {
	args: {
		...Default.args,
		items: [
			{ value: 'apple', label: 'Apple', description: 'A crisp fruit.' },
			{ value: 'banana', label: 'Banana', description: 'A soft fruit.' },
		],
	},
};

/**
 * When no value is selected, the trigger shows the default placeholder text.
 *
 * Use the `placeholder` prop to customize text shown.
 * Prefer a concise label without a trailing ellipsis.
 */
export const WithCustomPlaceholder: Story = {
	args: {
		'aria-label': 'Fruit',
		items: ITEMS,
		placeholder: 'Choose an item',
	},
};

const CustomFruitItem = ( { label }: { label: string } ) => (
	<span
		style={ {
			display: 'flex',
			alignItems: 'center',
			gap: 8,
		} }
	>
		<Avatar name={ label } size="xs" aria-hidden />
		{ label }
	</span>
);

/**
 * Customize the item list by passing a render function as `children`,
 * returning an `Item` subcomponent for each item. The trigger keeps the
 * standard item label.
 */
export const WithCustomItems: Story = {
	args: {
		...Default.args,
		defaultValue: ITEMS[ 0 ],
		children: ( item: ( typeof ITEMS )[ 0 ] ) => (
			<SearchableSelect.Item key={ item.value } value={ item }>
				<SearchableSelect.ItemLabel>
					😋 { item.label }
				</SearchableSelect.ItemLabel>
			</SearchableSelect.Item>
		),
	},
};

/**
 * Pass a `SearchableSelect.Trigger` element to `trigger` to customize button
 * props and content independently of the popup items.
 */
export const WithCustomTrigger: Story = {
	args: {
		...Default.args,
		defaultValue: ITEMS[ 0 ],
		trigger: (
			<SearchableSelect.Trigger
				onFocus={ action( 'onFocus' ) }
				onBlur={ action( 'onBlur' ) }
			>
				{ ( item ) =>
					item ? <CustomFruitItem label={ item.label } /> : null
				}
			</SearchableSelect.Trigger>
		),
	},
};

/**
 * Use the `emptyContent` prop to customize the empty state,
 * which shows whenever there are no matching items.
 */
export const WithCustomEmptyContent: Story = {
	args: {
		...Default.args,
		emptyContent: 'No fruits found 🥺',
	},
};

function GroupedResultCount() {
	return (
		<HiddenGroupedResultCount
			groups={ SearchableSelect.useFilteredItems< FixtureGroup >() }
		/>
	);
}

/**
 * To render grouped items, pass an array of groups to `items` (each with
 * `label` and `items` properties) and provide `children` that renders each
 * group using `SearchableSelect.Group`, `SearchableSelect.GroupLabel`,
 * and `SearchableSelect.Collection`. Grouped items have no default
 * renderer, so `children` is required.
 *
 * Pass the number of results as `statusContent`, because the position announced
 * with each item doesn't tell users the total. See the `Combobox`
 * [Usage Guidelines](?path=/docs/design-system-components-form-primitives-combobox--usage-guidelines).
 */
export const Grouped: Story = {
	args: {
		...Default.args,
		items: GROUPED_ITEMS,
		statusContent: <GroupedResultCount />,
		children: ( group: FixtureGroup ) => (
			<SearchableSelect.Group key={ group.label } items={ group.items }>
				<SearchableSelect.GroupLabel>
					{ group.label }
				</SearchableSelect.GroupLabel>
				<SearchableSelect.Collection>
					{ ( item: FixtureItem ) => (
						<SearchableSelect.Item
							key={ item.value }
							value={ item }
						>
							<SearchableSelect.ItemLabel>
								{ item.label }
							</SearchableSelect.ItemLabel>
						</SearchableSelect.Item>
					) }
				</SearchableSelect.Collection>
			</SearchableSelect.Group>
		),
	},
};

/**
 * Use `SearchableSelect.Separator` to set choices apart from each other.
 */
export const WithSeparator: Story = {
	args: {
		...Default.args,
		items: [ ...ITEMS.slice( 0, 3 ), { value: 'other', label: 'Other' } ],
		children: ( item: FixtureItem, index: number ) => (
			<Fragment key={ item.value }>
				{ item.value === 'other' && index > 0 && (
					<SearchableSelect.Separator />
				) }
				<SearchableSelect.Item value={ item }>
					<SearchableSelect.ItemLabel>
						{ item.label }
					</SearchableSelect.ItemLabel>
				</SearchableSelect.Item>
			</Fragment>
		),
	},
};

/**
 * Use `popupWidth` to constrain the popup relative to a narrow anchor.
 */
export const PopupWidth: Story = {
	decorators: [ narrowContainerDecorator ],
	args: {
		'aria-label': 'Tags',
		items: longLabelPopupItems,
		popupWidth: 'sm',
	},
};
