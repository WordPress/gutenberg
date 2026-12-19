import clsx from 'clsx';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components -- `Avatar` is marked "use with caution" while its API settles; the collaborator UI adopts it ahead of that, see #87841.
	Avatar,
} from '@wordpress/ui';
import styles from './style.module.scss';

export type CollaboratorAvatarProps = React.ComponentPropsWithoutRef<
	typeof Avatar
> & {
	/**
	 * Whether to dim the avatar to show that the collaborator is inactive,
	 * for example after they disconnect. The avatar drops its color, the image
	 * turns gray, and the avatar fades. Describe the inactive state in nearby
	 * text too.
	 *
	 * @default false
	 */
	dimmed?: boolean;
};

/**
 * The `@wordpress/ui` `Avatar` with an inactive state for collaborators.
 * Props other than `dimmed` go to the `Avatar`.
 *
 * ```jsx
 * <CollaboratorAvatar name="Alex Morgan" color="#008a20" dimmed />
 * ```
 */
export default function CollaboratorAvatar( {
	dimmed = false,
	color,
	className,
	...props
}: CollaboratorAvatarProps ) {
	return (
		<Avatar
			{ ...props }
			color={ dimmed ? undefined : color }
			className={ clsx( className, dimmed && styles.dimmed ) }
		/>
	);
}
