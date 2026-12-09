import type { Meta, StoryObj } from '@storybook/react-vite';
import { KeyboardShortcutWpAdmin } from './keyboard-shortcut-wp-admin';

const meta = {
	title: 'Design System/Patterns/Keyboard Shortcut in wp-admin',
	component: KeyboardShortcutWpAdmin,
	parameters: {
		controls: { disable: true },
	},
	tags: [ 'docs-only' ],
} satisfies Meta< typeof KeyboardShortcutWpAdmin >;

export default meta;

type Story = StoryObj< typeof meta >;

export const WpAdmin: Story = {
	name: 'wp-admin kbd styles',
	// Load the wp-admin stylesheets through the Global CSS toolbar option.
	globals: { css: 'wordpress' },
	render: () => <KeyboardShortcutWpAdmin />,
};
