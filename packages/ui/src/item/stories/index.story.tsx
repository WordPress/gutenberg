import type { Meta, StoryObj } from '@storybook/react-vite';
import {
	chartBar,
	cog,
	color,
	comment,
	download,
	envelope,
	home,
	image,
	lock,
	moreVertical,
	page,
	payment,
	people,
	post,
	reset,
	seen,
	unseen,
} from '@wordpress/icons';
import { useState } from '@wordpress/element';
import { Badge } from '../../badge';
import { Button } from '../../button';
import * as Card from '../../card';
import * as CollapsibleCard from '../../collapsible-card';
import { Icon } from '../../icon';
import { IconButton } from '../../icon-button';
import { Link } from '../../link';
import * as Menu from '../../menu';
import { Stack } from '../../stack';
import { Text } from '../../text';
import * as Item from '../index';

const meta: Meta< typeof Item.Group > = {
	title: 'Components/@wordpress-ui/Item',
	id: 'design-system-components-item',
	component: Item.Group,
	subcomponents: {
		'Item.LinkRow': Item.LinkRow,
		'Item.ButtonRow': Item.ButtonRow,
		'Item.ContentRow': Item.ContentRow,
		'Item.Visual': Item.Visual,
		'Item.Label': Item.Label,
		'Item.Description': Item.Description,
		'Item.Meta': Item.Meta,
		'Item.Actions': Item.Actions,
		'Item.ReorderHandle': Item.ReorderHandle,
	},
	parameters: {
		componentStatus: {
			status: 'use-with-caution',
			whereUsed: 'global',
			notes: 'API and design may change.',
		},
	},
};
export default meta;

type Story = StoryObj< typeof Item.Group >;

/**
 * Rows that take you somewhere. The whole row is the link.
 */
export const Default: Story = {
	args: {
		'aria-label': 'Settings',
		children: [
			<Item.LinkRow href="#users" key="users">
				<Item.Visual>
					<Icon icon={ people } />
				</Item.Visual>
				<Item.Label>Users</Item.Label>
				<Item.Description>
					Choose who can access your site, and what they can do.
				</Item.Description>
				<Item.Meta>
					<Badge intent="informational">4 users</Badge>
				</Item.Meta>
			</Item.LinkRow>,
			<Item.LinkRow href="#general" key="general">
				<Item.Visual>
					<Icon icon={ cog } />
				</Item.Visual>
				<Item.Label>General</Item.Label>
				<Item.Description>
					Site title, tagline, language, and time zone.
				</Item.Description>
			</Item.LinkRow>,
		],
	},
};

/**
 * The three rows: a link, a button, and static content with its own
 * controls.
 */
export const RowTypes: Story = {
	args: {
		'aria-label': 'Row types',
		children: [
			<Item.LinkRow href="#styles" key="link">
				<Item.Label>Global Styles</Item.Label>
				<Item.Description>Open typography and colors.</Item.Description>
			</Item.LinkRow>,
			<Item.ButtonRow onClick={ () => {} } key="button">
				<Item.Label>Export presets</Item.Label>
				<Item.Description>
					Download the current presets as JSON.
				</Item.Description>
			</Item.ButtonRow>,
			<Item.ContentRow key="content">
				<Item.Label>Soft shadow</Item.Label>
				<Item.Actions>
					<Button
						variant="outline"
						size="compact"
						aria-label="Edit soft shadow"
					>
						Edit
					</Button>
					<Button
						variant="minimal"
						tone="neutral"
						size="compact"
						aria-label="Remove soft shadow"
					>
						Remove
					</Button>
				</Item.Actions>
			</Item.ContentRow>,
		],
	},
};

/**
 * A button row with a control of its own. The control sits beside the
 * row's button, not inside it, and its name includes the row.
 */
export const ButtonRowWithActions: Story = {
	args: {
		'aria-label': 'Background',
		density: 'compact',
		children: [
			<Item.ButtonRow onClick={ () => {} } key="color">
				<Item.Visual>
					<Icon icon={ color } />
				</Item.Visual>
				<Item.Label>Color</Item.Label>
				<Item.Meta>#3858e9</Item.Meta>
				<Item.Actions>
					<IconButton
						label="Reset background color"
						icon={ reset }
						variant="minimal"
						tone="neutral"
						size="small"
					/>
				</Item.Actions>
			</Item.ButtonRow>,
		],
	},
};

/**
 * Each row has its own frame, and the rows are still one list. For rows
 * that each stand alone, such as connectors.
 */
export const Detached: Story = {
	args: {
		'aria-label': 'Connectors',
		variant: 'detached',
		children: [
			<Item.ContentRow key="akismet">
				<Item.Label>Akismet Anti-spam</Item.Label>
				<Item.Description>
					Protect your site from spam.
				</Item.Description>
				<Item.Actions>
					<Button
						variant="outline"
						size="compact"
						aria-label="Set up Akismet Anti-spam"
					>
						Set up
					</Button>
				</Item.Actions>
			</Item.ContentRow>,
			<Item.ContentRow key="anthropic">
				<Item.Label>Anthropic</Item.Label>
				<Item.Description>
					Text generation with Claude.
				</Item.Description>
				<Item.Actions>
					<Button
						variant="outline"
						size="compact"
						aria-label="Install Anthropic"
					>
						Install
					</Button>
				</Item.Actions>
			</Item.ContentRow>,
		],
	},
};

/**
 * In a `Card.FullBleed`, the rows run edge to edge and the card is the
 * frame.
 */
export const InsideACard: Story = {
	render: ( args ) => (
		<Card.Root>
			<Card.Header>
				<Card.Title render={ <h2 /> } id="item-story-notifications">
					Notifications
				</Card.Title>
				<Text variant="body-sm">
					Choose how you hear about activity on your site.
				</Text>
			</Card.Header>
			<Card.Content>
				<Card.FullBleed>
					<Item.Group { ...args } />
				</Card.FullBleed>
			</Card.Content>
		</Card.Root>
	),
	args: {
		'aria-labelledby': 'item-story-notifications',
		children: [
			<Item.LinkRow href="#email" key="email">
				<Item.Label>Email</Item.Label>
				<Item.Meta>
					<Badge intent="stable">On</Badge>
				</Item.Meta>
			</Item.LinkRow>,
			<Item.LinkRow href="#push" key="push">
				<Item.Label>Push notifications</Item.Label>
				<Item.Meta>
					<Badge>Off</Badge>
				</Item.Meta>
			</Item.LinkRow>,
		],
	},
};

/**
 * Controls that do not fit go in a menu. The whole row opens the service,
 * and the menu holds its other actions. The trigger's name includes the
 * row.
 */
export const WithOverflowMenu: Story = {
	args: {
		'aria-label': 'Connected services',
		children: [
			{
				key: 'payments',
				name: 'Payments',
				connected: true,
				description: 'Take card payments on your site.',
				icon: payment,
			},
			{
				key: 'analytics',
				name: 'Analytics',
				connected: false,
				description: 'See how visitors find and use your site.',
				icon: chartBar,
			},
			{
				key: 'email',
				name: 'Email delivery',
				connected: true,
				description: 'Send site emails through a dedicated service.',
				icon: envelope,
			},
		].map( ( service ) => (
			<Item.LinkRow href={ `#${ service.key }` } key={ service.key }>
				<Item.Visual>
					<Icon icon={ service.icon } />
				</Item.Visual>
				<Item.Label>{ service.name }</Item.Label>
				<Item.Description>{ service.description }</Item.Description>
				<Item.Meta>
					{ service.connected ? (
						<Badge intent="stable">Connected</Badge>
					) : (
						<Badge>Not connected</Badge>
					) }
				</Item.Meta>
				<Item.Actions>
					<Menu.Root>
						<Menu.Trigger
							render={
								<IconButton
									label={ `More actions for ${ service.name }` }
									icon={ moreVertical }
									variant="minimal"
									tone="neutral"
									size="compact"
								/>
							}
						/>
						<Menu.Popup>
							<Menu.LinkItem href={ `#${ service.key }-docs` }>
								<Menu.ItemLabel>
									View documentation
								</Menu.ItemLabel>
							</Menu.LinkItem>
							<Menu.Item>
								<Menu.ItemLabel>
									{ service.connected
										? 'Disconnect'
										: 'Connect' }
								</Menu.ItemLabel>
							</Menu.Item>
						</Menu.Popup>
					</Menu.Root>
				</Item.Actions>
			</Item.LinkRow>
		) ),
	},
};

/**
 * Several groups in one card, each named by its heading and in its own
 * `Card.FullBleed`. The content renders as a `Stack` to space them, so each
 * `Card.FullBleed` stays a direct child.
 */
export const InsideACollapsibleCard: Story = {
	render: () => (
		<CollapsibleCard.Root defaultOpen>
			<CollapsibleCard.Header role="heading" aria-level={ 2 }>
				<Card.Title>More settings</Card.Title>
			</CollapsibleCard.Header>
			<CollapsibleCard.Content
				render={ <Stack direction="column" gap="md" /> }
			>
				<Text
					variant="heading-sm"
					render={ <h3 /> }
					id="item-story-site"
				>
					Site
				</Text>
				<Card.FullBleed>
					<Item.Group aria-labelledby="item-story-site">
						<Item.LinkRow href="#privacy">
							<Item.Visual>
								<Icon icon={ lock } />
							</Item.Visual>
							<Item.Label>Privacy</Item.Label>
							<Item.Description>
								Choose who can see your site.
							</Item.Description>
						</Item.LinkRow>
						<Item.LinkRow href="#discussion">
							<Item.Visual>
								<Icon icon={ comment } />
							</Item.Visual>
							<Item.Label>Discussion</Item.Label>
							<Item.Description>
								Comments, pingbacks and moderation.
							</Item.Description>
						</Item.LinkRow>
					</Item.Group>
				</Card.FullBleed>
				<Text
					variant="heading-sm"
					render={ <h3 /> }
					id="item-story-content"
				>
					Content
				</Text>
				<Card.FullBleed>
					<Item.Group aria-labelledby="item-story-content">
						<Item.LinkRow href="#writing">
							<Item.Visual>
								<Icon icon={ post } />
							</Item.Visual>
							<Item.Label>Writing</Item.Label>
							<Item.Description>
								Default category and post format.
							</Item.Description>
						</Item.LinkRow>
						<Item.LinkRow href="#media">
							<Item.Visual>
								<Icon icon={ image } />
							</Item.Visual>
							<Item.Label>Media</Item.Label>
							<Item.Description>
								Image sizes and upload folders.
							</Item.Description>
						</Item.LinkRow>
					</Item.Group>
				</Card.FullBleed>
				<Link href="#all-settings">All settings</Link>
			</CollapsibleCard.Content>
		</CollapsibleCard.Root>
	),
};

/**
 * A row on its own, for something that is always one item. It draws its own
 * frame and is not a list.
 */
export const Standalone: StoryObj< typeof Item.LinkRow > = {
	render: ( args ) => (
		<Item.LinkRow { ...args }>
			<Item.Visual>
				<Icon icon={ download } />
			</Item.Visual>
			<Item.Label>Export</Item.Label>
			<Item.Description>
				Download your posts, pages, and media.
			</Item.Description>
		</Item.LinkRow>
	),
	args: {
		href: '#export',
	},
};

/**
 * Moves an entry of a list to a new position, as `onReorder` reports it.
 *
 * @param list      The list to reorder.
 * @param fromIndex The position of the entry before the move.
 * @param toIndex   The position of the entry after the move.
 */
function moveEntry< T >( list: T[], fromIndex: number, toIndex: number ) {
	const next = [ ...list ];
	const [ moved ] = next.splice( fromIndex, 1 );
	next.splice( toIndex, 0, moved );
	return next;
}

/**
 * Rows that users sort. With `onReorder`, the group reports each move, and
 * the `Item.ReorderHandle` of a row moves it: drag the handle, or press it
 * for a menu that moves the row up, down, to the top or to the bottom.
 * Update the order in `onReorder`, and give each row a stable `key`.
 */
export const Sortable: Story = {
	render: function Render( args ) {
		const [ fields, setFields ] = useState( [
			{ id: 'title', label: 'Title', visible: true },
			{ id: 'author', label: 'Author', visible: true },
			{ id: 'date', label: 'Date', visible: true },
			{ id: 'status', label: 'Status', visible: false },
			{ id: 'categories', label: 'Categories', visible: false },
		] );

		return (
			<Item.Group
				{ ...args }
				onReorder={ ( { fromIndex, toIndex } ) =>
					setFields( ( current ) =>
						moveEntry( current, fromIndex, toIndex )
					)
				}
			>
				{ fields.map( ( field ) => (
					<Item.ContentRow key={ field.id }>
						<Item.ReorderHandle
							label={ `Reorder ${ field.label }` }
						/>
						<Item.Label>{ field.label }</Item.Label>
						<Item.Actions>
							<IconButton
								label={ `${
									field.visible ? 'Hide' : 'Show'
								} ${ field.label }` }
								icon={ field.visible ? seen : unseen }
								variant="minimal"
								tone="neutral"
								size="small"
								onClick={ () =>
									setFields( ( current ) =>
										current.map( ( entry ) =>
											entry.id === field.id
												? {
														...entry,
														visible:
															! entry.visible,
													}
												: entry
										)
									)
								}
							/>
						</Item.Actions>
					</Item.ContentRow>
				) ) }
			</Item.Group>
		);
	},
	args: {
		'aria-label': 'Fields',
		density: 'compact',
	},
};

/**
 * The handle also sorts link and button rows. It sits above the link of
 * the row, so a drag from the handle never follows the link.
 */
export const SortableLinkRows: Story = {
	render: function Render( args ) {
		const [ pages, setPages ] = useState( [
			{ id: 'home', label: 'Home', icon: home },
			{ id: 'about', label: 'About', icon: page },
			{ id: 'blog', label: 'Blog', icon: post },
			{ id: 'contact', label: 'Contact', icon: envelope },
		] );

		return (
			<Item.Group
				{ ...args }
				onReorder={ ( { fromIndex, toIndex } ) =>
					setPages( ( current ) =>
						moveEntry( current, fromIndex, toIndex )
					)
				}
			>
				{ pages.map( ( entry ) => (
					<Item.LinkRow href={ `#${ entry.id }` } key={ entry.id }>
						<Item.ReorderHandle
							label={ `Reorder ${ entry.label }` }
						/>
						<Item.Visual>
							<Icon icon={ entry.icon } />
						</Item.Visual>
						<Item.Label>{ entry.label }</Item.Label>
					</Item.LinkRow>
				) ) }
			</Item.Group>
		);
	},
	args: {
		'aria-label': 'Menu items',
	},
};
