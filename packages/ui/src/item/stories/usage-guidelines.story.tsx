import type { Meta, StoryObj } from '@storybook/react-vite';
import { Badge } from '../../badge';
import { Stack } from '../../stack';
import { Text } from '../../text';
import * as Item from '../index';

const meta: Meta = {
	title: 'Components/@wordpress-ui/Item/Usage Guidelines',
	id: 'design-system-components-item-usage-guidelines',
	parameters: {
		controls: { disable: true },
	},
	tags: [ '!dev' /* Hide individual story pages from sidebar */ ],
};
export default meta;

type Story = StoryObj;

/**
 * Uniform rows that users scan as a set are joined in one frame.
 */
export const Joined: Story = {
	render: () => (
		<Item.Group aria-label="Features">
			<Item.LinkRow href="#comments">
				<Item.Label>Comments</Item.Label>
				<Item.Meta>
					<Badge intent="stable">Enabled</Badge>
				</Item.Meta>
				<Item.Chevron />
			</Item.LinkRow>
			<Item.LinkRow href="#pingbacks">
				<Item.Label>Pingbacks</Item.Label>
				<Item.Meta>
					<Badge>Disabled</Badge>
				</Item.Meta>
				<Item.Chevron />
			</Item.LinkRow>
		</Item.Group>
	),
};

/**
 * Rows that belong to different sections go in separate groups, each named
 * by its own heading.
 */
export const SeparateGroups: Story = {
	render: () => (
		<Stack direction="column" gap="xl">
			<Stack direction="column" gap="sm">
				<Text
					variant="heading-md"
					render={ <h3 /> }
					id="item-story-access"
				>
					Access
				</Text>
				<Item.Group aria-labelledby="item-story-access">
					<Item.LinkRow href="#collaborators">
						<Item.Label>Collaborators</Item.Label>
						<Item.Chevron />
					</Item.LinkRow>
					<Item.LinkRow href="#moderation">
						<Item.Label>Moderation options</Item.Label>
						<Item.Chevron />
					</Item.LinkRow>
				</Item.Group>
			</Stack>
			<Stack direction="column" gap="sm">
				<Text
					variant="heading-md"
					render={ <h3 /> }
					id="item-story-automation"
				>
					Automation
				</Text>
				<Item.Group aria-labelledby="item-story-automation">
					<Item.LinkRow href="#webhooks">
						<Item.Label>Webhooks</Item.Label>
						<Item.Chevron />
					</Item.LinkRow>
				</Item.Group>
			</Stack>
		</Stack>
	),
};
