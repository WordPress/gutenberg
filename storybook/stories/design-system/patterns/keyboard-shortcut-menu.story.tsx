import type { Meta, StoryObj } from '@storybook/react-vite';
import { KeyboardShortcutMenu } from './keyboard-shortcut-menu';

const meta = {
	title: 'Design System/Patterns/Keyboard Shortcut in Menu',
	component: KeyboardShortcutMenu,
	parameters: {
		controls: { disable: true },
	},
	tags: [ 'docs-only' ],
} satisfies Meta< typeof KeyboardShortcutMenu >;

export default meta;

type Story = StoryObj< typeof meta >;

export const InMenu: Story = {
	name: 'In a menu',
	render: () => <KeyboardShortcutMenu />,
};
