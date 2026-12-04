import { Fragment } from '@wordpress/element';
import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import type { Taxonomy } from '@wordpress/core-data';
import type { ComponentType, ReactNode } from 'react';
import HierarchicalTermSelector from './hierarchical-term-selector';
import FlatTermSelector from './flat-term-selector';
import { store as editorStore } from '../../store';

type TaxonomyWrapper = ( content: ReactNode, taxonomy: Taxonomy ) => ReactNode;

const identity: TaxonomyWrapper = ( x ) => x;

/**
 * Renders the taxonomies associated with a post.
 *
 * @param props                 The component props.
 * @param props.taxonomyWrapper The wrapper function for each taxonomy component.
 *
 * @return An array of JSX elements representing the visible taxonomies.
 */
export function PostTaxonomies( {
	taxonomyWrapper = identity,
}: {
	taxonomyWrapper?: TaxonomyWrapper;
} ) {
	const { postType, taxonomies } = useSelect( ( select ) => {
		return {
			postType: select( editorStore ).getCurrentPostType(),
			taxonomies: select( coreStore ).getEntityRecords< Taxonomy >(
				'root',
				'taxonomy'
			),
		};
	}, [] );
	const visibleTaxonomies = ( taxonomies ?? [] ).filter(
		( taxonomy ) =>
			// In some circumstances .visibility can end up as undefined so optional chaining operator required.
			// https://github.com/WordPress/gutenberg/issues/40326
			!! postType &&
			taxonomy.types.includes( postType ) &&
			taxonomy.visibility?.show_ui
	);

	return visibleTaxonomies.map( ( taxonomy ) => {
		const TaxonomyComponent = ( taxonomy.hierarchical
			? HierarchicalTermSelector
			: FlatTermSelector ) as unknown as ComponentType< {
			slug: string;
		} >;

		return (
			<Fragment key={ `taxonomy-${ taxonomy.slug }` }>
				{ taxonomyWrapper(
					<TaxonomyComponent slug={ taxonomy.slug } />,
					taxonomy
				) }
			</Fragment>
		);
	} );
}

export default PostTaxonomies;
