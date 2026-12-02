import { EmptyState } from '@wordpress/ui';
import { __ } from '@wordpress/i18n';

/**
 * Stands in for a view that isn't built yet.
 *
 * @param props       Component props.
 * @param props.icon  The view's icon.
 * @param props.title The view's name.
 * @return The placeholder.
 */
export function Placeholder( {
	icon,
	title,
}: {
	icon: React.JSX.Element;
	title: string;
} ) {
	return (
		<EmptyState.Root>
			<EmptyState.Icon icon={ icon } />
			<EmptyState.Title>{ title }</EmptyState.Title>
			<EmptyState.Description>
				{ __( 'Not built yet.' ) }
			</EmptyState.Description>
		</EmptyState.Root>
	);
}
