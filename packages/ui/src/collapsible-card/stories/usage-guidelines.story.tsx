import type { Meta, StoryObj } from '@storybook/react-vite';
import { Badge } from '../../badge';
import * as Card from '../../card';
import { Link } from '../../link';
import { Stack } from '../../stack';
import { Text } from '../../text';
import * as CollapsibleCard from '../index';

const meta: Meta< typeof CollapsibleCard.Root > = {
	title: 'Components/@wordpress-ui/CollapsibleCard/Usage Guidelines',
	id: 'design-system-components-collapsiblecard-usage-guidelines',
	component: CollapsibleCard.Root,
	parameters: {
		controls: { disable: true },
	},
	tags: [ '!dev' /* Hide individual story pages from sidebar */ ],
};
export default meta;

type Story = StoryObj< typeof CollapsibleCard.Root >;

/**
 * A short title, plus a status or value in `HeaderDescription`.
 */
export const HeaderWithStatus: Story = {
	render: () => (
		<Stack direction="column" gap="lg">
			<CollapsibleCard.Root>
				<CollapsibleCard.Header>
					<Stack justify="space-between" align="center">
						<Card.Title>Spam protection</Card.Title>
						<CollapsibleCard.HeaderDescription>
							<Badge intent="stable">On</Badge>
						</CollapsibleCard.HeaderDescription>
					</Stack>
				</CollapsibleCard.Header>
				<CollapsibleCard.Content>
					<Text render={ <p /> }>Spam protection settings.</Text>
				</CollapsibleCard.Content>
			</CollapsibleCard.Root>
			<CollapsibleCard.Root>
				<CollapsibleCard.Header>
					<Stack justify="space-between" align="center">
						<Card.Title>Default sender</Card.Title>
						<CollapsibleCard.HeaderDescription>
							news@example.com
						</CollapsibleCard.HeaderDescription>
					</Stack>
				</CollapsibleCard.Header>
				<CollapsibleCard.Content>
					<Text render={ <p /> }>Default sender settings.</Text>
				</CollapsibleCard.Content>
			</CollapsibleCard.Root>
		</Stack>
	),
};

/**
 * Explanations and links go at the start of the content, not in the header.
 */
export const IntroductionInContent: Story = {
	render: () => (
		<CollapsibleCard.Root defaultOpen>
			<CollapsibleCard.Header>
				<Card.Title>Tracking</Card.Title>
			</CollapsibleCard.Header>
			<CollapsibleCard.Content>
				<Stack direction="column" gap="md">
					<Text render={ <p /> }>
						Choose how much data to collect about opens and clicks.{ ' ' }
						<Link href="https://example.com" openInNewTab>
							Learn more about tracking
						</Link>
					</Text>
					<Text render={ <p /> }>The tracking settings go here.</Text>
				</Stack>
			</CollapsibleCard.Content>
		</CollapsibleCard.Root>
	),
};
