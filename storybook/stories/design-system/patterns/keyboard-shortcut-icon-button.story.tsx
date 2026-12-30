import type { Meta, StoryObj } from '@storybook/react-vite';
import { KeyboardShortcutIconButton } from './keyboard-shortcut-icon-button';

const meta = {
	title: 'Design System/Patterns/Keyboard Shortcut in Icon Button',
	component: KeyboardShortcutIconButton,
	parameters: {
		controls: { disable: true },
	},
	tags: [ 'docs-only' ],
} satisfies Meta< typeof KeyboardShortcutIconButton >;

export default meta;

type Story = StoryObj< typeof meta >;

export const InIconButton: Story = {
	name: 'In an icon button tooltip',
	render: () => <KeyboardShortcutIconButton />,
};
