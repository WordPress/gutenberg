import type { Meta, StoryObj } from '@storybook/react-vite';
import CollaboratorAvatar from '..';

// Served from `storybook/static`.
const IMAGE_SRC = 'profile-picture.svg';

/**
 * The `@wordpress/ui` `Avatar` with an inactive state for collaborators who
 * have disconnected. A dimmed avatar drops its color, turns gray and fades.
 */
const meta: Meta< typeof CollaboratorAvatar > = {
	id: 'editor-collaboratoravatar',
	title: 'Editor/Collaborator Avatar',
	component: CollaboratorAvatar,
	args: { name: 'Alex Morgan', color: '#008a20' },
};
export default meta;

type Story = StoryObj< typeof CollaboratorAvatar >;

export const Default: Story = {
	args: { src: IMAGE_SRC, active: true },
};

/** Active and dimmed avatars side by side, with initials and with an image. */
export const Dimmed: Story = {
	render: ( args ) => (
		<div style={ { display: 'flex', gap: 16, alignItems: 'center' } }>
			<CollaboratorAvatar { ...args } active />
			<CollaboratorAvatar { ...args } dimmed />
			<CollaboratorAvatar { ...args } src={ IMAGE_SRC } active />
			<CollaboratorAvatar { ...args } src={ IMAGE_SRC } dimmed />
		</div>
	),
};
