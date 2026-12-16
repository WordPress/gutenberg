import type { Meta, StoryObj } from '@storybook/react-vite';
import * as Card from '../../card';
import { Stack } from '../../stack';
import { Text } from '../../text';
import * as CollapsibleCard from '../index';

const meta: Meta< typeof CollapsibleCard.Root > = {
	tags: [ 'manifest' ],
	title: 'Components/@wordpress-ui/CollapsibleCard',
	id: 'design-system-components-collapsiblecard',
	component: CollapsibleCard.Root,
	subcomponents: {
		'CollapsibleCard.Header': CollapsibleCard.Header,
		'CollapsibleCard.HeaderDescription': CollapsibleCard.HeaderDescription,
		'CollapsibleCard.Content': CollapsibleCard.Content,
		'Card.FullBleed': Card.FullBleed,
	},
	parameters: {
		componentStatus: {
			status: 'recommended',
			whereUsed: 'global',
		},
	},
};
export default meta;

type Story = StoryObj< typeof CollapsibleCard.Root >;

/**
 * A collapsible card that starts collapsed.
 */
export const Default: Story = {
	args: {
		children: [
			<CollapsibleCard.Header key="header">
				<Card.Title>Collapsible card (closed by default)</Card.Title>
			</CollapsibleCard.Header>,
			<CollapsibleCard.Content key="content">
				<Text render={ <p /> }>
					This is the collapsible content area. It can contain any
					elements, just like a regular Card.Content.
				</Text>
				<Text render={ <p /> }>
					When collapsed, only the header and chevron are visible.
				</Text>
			</CollapsibleCard.Content>,
		],
	},
};

/**
 * A collapsible card that starts expanded, using `defaultOpen`.
 */
export const InitiallyOpened: Story = {
	// `defaultOpen` (uncontrolled) and `open` (controlled) should not be
	// used together — disable the `open` control to avoid confusion.
	argTypes: { open: { control: false } },
	args: {
		...Default.args,
		defaultOpen: true,
		children: [
			<CollapsibleCard.Header key="header">
				<Card.Title>Expanded by default</Card.Title>
			</CollapsibleCard.Header>,
			<CollapsibleCard.Content key="content">
				<Text render={ <p /> }>
					This content is visible until you collapse the card.
				</Text>
			</CollapsibleCard.Content>,
		],
	},
};

/**
 * A disabled collapsible card cannot be toggled by the user.
 */
export const Disabled: Story = {
	args: {
		...Default.args,
		disabled: true,
		children: [
			<CollapsibleCard.Header key="header">
				<Card.Title>Disabled card</Card.Title>
			</CollapsibleCard.Header>,
			<CollapsibleCard.Content key="content">
				<Text render={ <p /> }>
					The header is not interactive when disabled.
				</Text>
			</CollapsibleCard.Content>,
		],
	},
};

/**
 * Multiple collapsible cards stacked vertically, simulating a typical
 * settings-panel or FAQ-style layout.
 */
export const Stacked: Story = {
	parameters: { controls: { disable: true } },
	render: () => (
		<Stack direction="column" gap="lg">
			{ [
				'General',
				'Advanced',
				'Accessibility',
				'Performance',
				'Privacy',
				'Notifications',
			].map( ( title ) => (
				<CollapsibleCard.Root key={ title }>
					<CollapsibleCard.Header>
						<Card.Title>{ title }</Card.Title>
					</CollapsibleCard.Header>
					<CollapsibleCard.Content>
						<Text render={ <p /> }>
							Configure all { title.toLowerCase() } settings for
							your site. Changes here affect how your site behaves
							across all pages and posts.
						</Text>
						<Text render={ <p /> }>
							Review each option carefully before saving. Some
							changes may require a page reload to take effect.
							Hover over individual options for more details about
							what they control.
						</Text>
						<Text render={ <p /> }>
							If you&apos;re unsure about a setting, you can
							always reset to defaults using the button at the
							bottom of this section. Your previous configuration
							will be saved as a backup.
						</Text>
					</CollapsibleCard.Content>
				</CollapsibleCard.Root>
			) ) }
		</Stack>
	),
};

/**
 * `CollapsibleCard.Header` renders a `<div>` wrapper by default. Pass
 * `role="heading"` and `aria-level` to expose the wrapper as a heading
 * around the trigger and contribute to the document outline. The right
 * level depends on the surrounding outline, so the consumer is expected to
 * opt in. Don't render the wrapper as a native `<h1>`–`<h6>` element: the
 * trigger is a `<div>`, which a native heading can't contain.
 */
export const WithHeading: Story = {
	parameters: { controls: { disable: true } },
	render: () => (
		<Stack direction="column" gap="lg">
			<CollapsibleCard.Root>
				<CollapsibleCard.Header role="heading" aria-level={ 2 }>
					<Card.Title>Heading level 2</Card.Title>
				</CollapsibleCard.Header>
				<CollapsibleCard.Content>
					<Text render={ <p /> }>
						The wrapper is exposed as a level 2 heading that
						contains the toggle button.
					</Text>
				</CollapsibleCard.Content>
			</CollapsibleCard.Root>
			<CollapsibleCard.Root>
				<CollapsibleCard.Header role="heading" aria-level={ 3 }>
					<Card.Title>Heading level 3</Card.Title>
				</CollapsibleCard.Header>
				<CollapsibleCard.Content>
					<Text render={ <p /> }>
						Pass any aria-level from 1 to 6 to choose the level that
						fits the surrounding document outline.
					</Text>
				</CollapsibleCard.Content>
			</CollapsibleCard.Root>
			<CollapsibleCard.Root>
				<CollapsibleCard.Header>
					<Card.Title>No heading (default)</Card.Title>
				</CollapsibleCard.Header>
				<CollapsibleCard.Content>
					<Text render={ <p /> }>
						Without a heading role, the header wraps the trigger in
						a plain div and does not contribute to the document
						outline.
					</Text>
				</CollapsibleCard.Content>
			</CollapsibleCard.Root>
		</Stack>
	),
};

/**
 * A collapsible card with a `HeaderDescription` that provides a short
 * status or summary value as an `aria-describedby` relationship. Keep the
 * description short and free of links or other interactive elements. See
 * the [Usage Guidelines](?path=/docs/design-system-components-collapsiblecard-usage-guidelines--docs)
 * for what belongs in the header and what belongs in the content.
 */
export const WithHeaderDescription: Story = {
	argTypes: {
		open: { control: false },
		defaultOpen: { control: false },
		onOpenChange: { control: false },
	},
	render: ( {
		open: _open,
		defaultOpen: _defaultOpen,
		onOpenChange: _onOpenChange,
		...restArgs
	} ) => (
		<CollapsibleCard.Root { ...restArgs }>
			<CollapsibleCard.Header>
				<Stack justify="space-between" align="center">
					<Card.Title>Settings</Card.Title>
					<CollapsibleCard.HeaderDescription>
						3 items configured
					</CollapsibleCard.HeaderDescription>
				</Stack>
			</CollapsibleCard.Header>
			<CollapsibleCard.Content>
				<Text render={ <p /> }>
					The description appears next to the title.
				</Text>
			</CollapsibleCard.Content>
		</CollapsibleCard.Root>
	),
};

/**
 * Visual comparison: a `CollapsibleCard` (open) next to a regular `Card`
 * to verify identical spacing and layout.
 */
export const ComparedToCard: Story = {
	// `defaultOpen` (uncontrolled) and `open` (controlled) should not be
	// used together — disable the `open` control to avoid confusion.
	argTypes: { open: { control: false } },
	args: {
		...Default.args,
		defaultOpen: true,
	},
	render: ( { open, defaultOpen, onOpenChange, disabled, ...restArgs } ) => (
		<Stack direction="column" gap="lg">
			<CollapsibleCard.Root
				open={ open }
				defaultOpen={ defaultOpen }
				onOpenChange={ onOpenChange }
				disabled={ disabled }
				{ ...restArgs }
			>
				<CollapsibleCard.Header>
					<Card.Title>CollapsibleCard (open)</Card.Title>
				</CollapsibleCard.Header>
				<CollapsibleCard.Content>
					<Text render={ <p /> }>
						Content should align with the regular card below.
					</Text>
				</CollapsibleCard.Content>
			</CollapsibleCard.Root>
			<Card.Root { ...restArgs }>
				<Card.Header>
					<Card.Title>Regular Card</Card.Title>
				</Card.Header>
				<Card.Content>
					<Text render={ <p /> }>
						Content should align with the collapsible card above.
					</Text>
				</Card.Content>
			</Card.Root>
		</Stack>
	),
};

/**
 * When `Card.FullBleed` is the sole child of `CollapsibleCard.Content` and a
 * header sits above it, the media bumps against the card&apos;s side and
 * bottom edges while the header retains its normal padding. (Unlike a plain
 * `Card`, a header is always required here for the collapse trigger — see
 * `Card` stories for a body-only `FullBleedCoverOnly` example.)
 */
export const FullBleedCoverWithHeader: Story = {
	argTypes: { open: { control: false } },
	args: {
		defaultOpen: true,
		children: [
			<CollapsibleCard.Header key="header">
				<Card.Title>Card title</Card.Title>
			</CollapsibleCard.Header>,
			<CollapsibleCard.Content key="content">
				<Card.FullBleed>
					<div
						style={ {
							height: 180,
							background:
								'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
						} }
					/>
				</Card.FullBleed>
			</CollapsibleCard.Content>,
		],
	},
};

/**
 * `Card.FullBleed` breaks out of the content padding to span edge-to-edge.
 * Useful for images, dividers, or embedded content inside the collapsible
 * region.
 */
export const WithFullBleed: Story = {
	argTypes: { open: { control: false } },
	args: {
		defaultOpen: true,
		children: [
			<CollapsibleCard.Header key="header">
				<Card.Title>Featured image</Card.Title>
			</CollapsibleCard.Header>,
			<CollapsibleCard.Content
				render={ <Stack direction="column" gap="lg" /> }
				key="content"
			>
				<Card.FullBleed>
					<div
						style={ {
							height: 160,
							background:
								'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
						} }
					/>
				</Card.FullBleed>
				<Text render={ <p /> }>Content below the full-bleed area.</Text>
			</CollapsibleCard.Content>,
		],
	},
};
