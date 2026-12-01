import clsx from 'clsx';
import { chevronDownSmall, chevronRightSmall } from '@wordpress/icons';
import { Icon } from '../../icon';
import styles from './style.module.css';
import type { ItemChevronDirection } from './types';

export function ItemChevron( {
	className,
	direction,
	rotateOnOpen = true,
}: {
	className?: string;
	direction: ItemChevronDirection;
	rotateOnOpen?: boolean;
} ) {
	// The down chevron is cropped to the 16px around its glyph, as Checkbox
	// crops its check. The glyph and stroke keep their size, and spacing tokens
	// then measure from close to the glyph instead of from empty space.
	const isCropped = direction === 'block-end';

	return (
		<Icon
			className={ clsx(
				styles[ 'item-chevron' ],
				styles[ `item-chevron--${ direction }` ],
				rotateOnOpen && styles[ 'item-chevron--rotate-on-open' ],
				className
			) }
			icon={
				direction === 'block-end' ? chevronDownSmall : chevronRightSmall
			}
			size={ isCropped ? 16 : 24 }
			viewBox={ isCropped ? '4 4 16 16' : undefined }
			aria-hidden="true"
		/>
	);
}
