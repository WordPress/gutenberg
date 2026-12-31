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
						<Card.Title>Comments</Card.Title>
						<CollapsibleCard.HeaderDescription>
							<Badge>On</Badge>
						</CollapsibleCard.HeaderDescription>
					</Stack>
				</CollapsibleCard.Header>
				<CollapsibleCard.Content>
					<Text render={ <p /> }>Comment settings.</Text>
				</CollapsibleCard.Content>
			</CollapsibleCard.Root>
			<CollapsibleCard.Root>
				<CollapsibleCard.Header>
					<Stack justify="space-between" align="center">
						<Card.Title>Site language</Card.Title>
						<CollapsibleCard.HeaderDescription>
							English (United States)
						</CollapsibleCard.HeaderDescription>
					</Stack>
				</CollapsibleCard.Header>
				<CollapsibleCard.Content>
					<Text render={ <p /> }>Language settings.</Text>
				</CollapsibleCard.Content>
			</CollapsibleCard.Root>
		</Stack>
	),
};

/**
 * One line in `HeaderDescription` says what the section is for. The longer
 * explanation and its link go at the start of the content.
 */
export const IntroductionInContent: Story = {
	render: () => (
		<CollapsibleCard.Root defaultOpen>
			<CollapsibleCard.Header>
				<Stack direction="column" gap="xs">
					<Card.Title>Privacy</Card.Title>
					<CollapsibleCard.HeaderDescription>
						Choose what data your site collects about visitors.
					</CollapsibleCard.HeaderDescription>
				</Stack>
			</CollapsibleCard.Header>
			<CollapsibleCard.Content>
				<Stack direction="column" gap="md">
					<Text render={ <p /> }>
						Some of these settings affect what you need to say in
						your privacy policy, and the laws that apply depend on
						where your visitors live.{ ' ' }
						<Link href="https://example.com" openInNewTab>
							Learn more about privacy
						</Link>
					</Text>
					<Text render={ <p /> }>The privacy settings go here.</Text>
				</Stack>
			</CollapsibleCard.Content>
		</CollapsibleCard.Root>
	),
};
