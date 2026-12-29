import type { Meta, StoryObj } from '@storybook/react-vite';
import { __ } from '@wordpress/i18n';
import { Button as WCButton } from '@wordpress/components';
import Warning from '../';

const meta: Meta< typeof Warning > = {
	id: 'blockeditor-warning',
	title: 'Editor/Block Editor/Warning',
	component: Warning,
	parameters: {
		docs: {
			canvas: { sourceState: 'shown' },
			description: {
				component:
					'Displays a warning message with optional action buttons and secondary actions dropdown.',
			},
		},
	},
	argTypes: {
		children: {
			control: 'text',
			description:
				'Intended to represent the block to which the warning pertains.',
			table: {
				type: { summary: 'string|element' },
			},
		},
		className: {
			control: 'text',
			description: 'Classes to pass to element.',
			table: {
				type: { summary: 'string' },
			},
		},
		actions: {
			control: 'object',
			description:
				'An array of elements to be rendered as action buttons in the warning element.',
			table: {
				type: { summary: 'Element[]' },
			},
		},
		secondaryActions: {
			control: 'object',
			description:
				'An array of { title, onClick } to be rendered as options in a dropdown of secondary actions.',
			table: {
				type: { summary: '{ title: string, onClick: Function }[]' },
			},
		},
	},
};

export default meta;

type Story = StoryObj< typeof meta >;

export const Default: Story = {
	args: {
		children: __( 'This block ran into an issue.' ),
	},
};

export const WithActions: Story = {
	args: {
		...Default.args,
		actions: [
			<WCButton key="fix-issue" __next40pxDefaultSize variant="primary">
				{ __( 'Fix issue' ) }
			</WCButton>,
		],
	},
};

export const WithSecondaryActions: Story = {
	args: {
		...Default.args,
		secondaryActions: [
			{ title: __( 'Get help' ) },
			{ title: __( 'Remove block' ) },
		],
	},
};
