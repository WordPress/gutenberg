import clsx from 'clsx';
import { Icon as WCIcon, type IconType } from '@wordpress/components';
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
	 * turns gray, and the avatar fades.
	 *
	 * @default false
	 */
	dimmed?: boolean;
	/**
	 * An icon shown over the center of a dimmed avatar, at full opacity.
	 * It is decorative: describe the inactive state in nearby text.
	 */
	statusIndicator?: IconType | null;
};

/**
 * The `@wordpress/ui` `Avatar` with an inactive state for collaborators.
 * Props other than `dimmed` and `statusIndicator` go to the `Avatar`.
 *
 * ```jsx
 * <CollaboratorAvatar name="Alex Morgan" color="#008a20" dimmed />
 * ```
 */
export default function CollaboratorAvatar( {
	dimmed = false,
	statusIndicator,
	color,
	className,
	...props
}: CollaboratorAvatarProps ) {
	return (
		<span className={ styles.root }>
			<Avatar
				{ ...props }
				color={ dimmed ? undefined : color }
				className={ clsx( className, dimmed && styles.dimmed ) }
			/>
			{ dimmed && !! statusIndicator && (
				<span
					className={ styles[ 'status-indicator' ] }
					aria-hidden="true"
				>
					<WCIcon icon={ statusIndicator } />
				</span>
			) }
		</span>
	);
}
