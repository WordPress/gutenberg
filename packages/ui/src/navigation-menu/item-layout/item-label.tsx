import type { ReactNode } from 'react';
import { Text } from '../../text';
import styles from './style.module.css';

/**
 * Renders an item's label.
 */
export function ItemLabel( {
	children,
	id,
}: {
	children?: ReactNode;
	id?: string;
} ) {
	return (
		<Text
			id={ id }
			variant="body-md"
			data-wp-ui-navigation-item-label=""
			className={ styles[ 'item-label' ] }
		>
			{ children }
		</Text>
	);
}
