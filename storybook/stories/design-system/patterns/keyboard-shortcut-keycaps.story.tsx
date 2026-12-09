import type { Meta, StoryObj } from '@storybook/react-vite';
import { KeyboardShortcutKeycaps } from './keyboard-shortcut-keycaps';

const meta = {
	title: 'Design System/Patterns/Keyboard Shortcut Keycaps',
	component: KeyboardShortcutKeycaps,
	parameters: {
		controls: { disable: true },
	},
	tags: [ 'docs-only' ],
} satisfies Meta< typeof KeyboardShortcutKeycaps >;

export default meta;

type Story = StoryObj< typeof meta >;

export const Keycaps: Story = {
	name: 'Styled keycaps',
	render: () => <KeyboardShortcutKeycaps />,
};
