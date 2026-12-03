import type { Avatar as _Avatar } from '@base-ui/react/avatar';
import type { ComponentProps } from '../utils/types';

export type AvatarProps = Omit<
	ComponentProps< typeof _Avatar.Root >,
	'color'
> & {
	/**
	 * The person's display name, used for initials and the default accessible label.
	 * Initials use the first complete character of the first and last
	 * whitespace-separated words. Single-word names show one larger initial.
	 * Invisible characters are skipped.
	 * Names without displayable characters leave the fallback empty and warn
	 * during development.
	 */
	name: string;
	/**
	 * The URL of the profile image. Initials appear if the image is unavailable.
	 */
	src?: React.ComponentProps< typeof _Avatar.Image >[ 'src' ];
	/**
	 * The CORS setting for the profile image request.
	 */
	crossOrigin?: React.ComponentProps< 'img' >[ 'crossOrigin' ];
	/**
	 * Locale used for character segmentation and uppercase conversion.
	 * Defaults to the runtime's locale.
	 */
	locale?: string;
	/**
	 * Sets the active ring color. The opaque fallback fill lightens or darkens
	 * that color to contrast with the ring, and the initials use a contrasting tint.
	 * When active, choose a color that contrasts with the surrounding surface.
	 * Accepts CSS colors and variables that resolve to a color. Do not use
	 * `currentColor`, including through variables, or CSS-wide keywords such as
	 * `inherit`. Unusable colors use neutral defaults.
	 */
	color?: React.CSSProperties[ 'color' ];
	/**
	 * Whether to display the activity ring. This is a visual indication only;
	 * consumers supply any activity descriptions or announcements.
	 * Does not indicate keyboard focus, hover, or selection.
	 *
	 * @default false
	 */
	active?: boolean;
	/**
	 * The intended image size on high-DPI screens. The outer footprint adds
	 * 3px for the activity ring, whether or not the avatar is active, so
	 * turning `active` on or off never shifts the layout. Lay out the content
	 * around the avatar against the footprint:
	 *
	 * - `xs`: a 16px image in a 19px footprint.
	 * - `sm`: a 24px image in a 27px footprint.
	 * - `md`: a 32px image in a 35px footprint.
	 * - `lg`: a 40px image in a 43px footprint.
	 * - `xl`: a 64px image in a 67px footprint.
	 *
	 * The footprint is the same at every display density. The image adjusts
	 * to the theme's focus-ring width within it, so on standard-density
	 * screens, where the ring is wider, the image is 1px smaller.
	 *
	 * @default "md"
	 */
	size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
	/**
	 * The shape of the image and activity ring. Square images use the theme's
	 * corner radius for buttons and controls.
	 *
	 * @default "circle"
	 */
	shape?: 'circle' | 'square';
};
