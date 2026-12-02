import { hasContent } from './has-content';
import { ItemLabel } from './item-label';
import styles from './style.module.css';
import type { InternalItemLayoutProps } from './types';

export function ItemLayout( {
	children,
	labelId,
	labelTrailing,
	prefix,
	suffix,
	suffixId,
	trailing,
}: InternalItemLayoutProps ) {
	return (
		<>
			{ hasContent( prefix ) && (
				<span
					className={ styles[ 'item-prefix' ] }
					data-wp-ui-item-layout-prefix=""
					data-wp-ui-item-layout-muted=""
				>
					<span className={ styles[ 'accessory-content' ] }>
						{ prefix }
					</span>
				</span>
			) }
			<span className={ styles[ 'item-content' ] }>
				<ItemLabel id={ labelId }>
					{ children }
					{ /*
					 * A no-break space keeps trailing content, such as the
					 * new-tab indicator, on the line of the label's last word.
					 */ }
					{ labelTrailing && (
						<>
							{ '\u00A0' }
							{ labelTrailing }
						</>
					) }
				</ItemLabel>
				{ hasContent( suffix ) && (
					<span
						id={ suffixId }
						className={ styles[ 'item-suffix' ] }
						data-wp-ui-item-layout-suffix=""
						data-wp-ui-item-layout-muted=""
					>
						<span className={ styles[ 'accessory-content' ] }>
							{ suffix }
						</span>
					</span>
				) }
				{ hasContent( trailing ) && (
					<span
						className={ styles[ 'item-trailing' ] }
						data-wp-ui-item-layout-trailing=""
						data-wp-ui-item-layout-muted=""
					>
						<span className={ styles[ 'accessory-content' ] }>
							{ trailing }
						</span>
					</span>
				) }
			</span>
		</>
	);
}
