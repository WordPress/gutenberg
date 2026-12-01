import { Children } from '@wordpress/element';
import { ItemLabel } from './item-label';
import styles from './style.module.css';
import type { InternalItemLayoutProps } from './types';

function hasContent( content: InternalItemLayoutProps[ 'prefix' ] ) {
	return Children.toArray( content ).some( ( child ) => child !== '' );
}

export function ItemLayout( {
	children,
	labelId,
	labelTrailing,
	prefix,
	suffix,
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
					{ labelTrailing && <> { labelTrailing }</> }
				</ItemLabel>
				{ hasContent( suffix ) && (
					<span
						className={ styles[ 'item-suffix' ] }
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
