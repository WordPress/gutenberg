import { BaseControl, Button as WCButton } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import type { Taxonomy, Term } from '@wordpress/core-data';
import { unescapeTerms } from '../../utils/terms';

const MIN_MOST_USED_TERMS = 3;
const DEFAULT_QUERY = {
	per_page: 10,
	orderby: 'count',
	order: 'desc',
	hide_empty: true,
	_fields: 'id,name,count',
	context: 'view',
};

type MostUsedTerm = Term< 'view' > & { id: number; name: string };

export default function MostUsedTerms( {
	onSelect,
	taxonomy,
}: {
	onSelect: ( term: MostUsedTerm ) => void;
	taxonomy: Taxonomy< 'edit' >;
} ) {
	const { _terms, showTerms } = useSelect(
		( select ) => {
			const mostUsedTerms = select(
				coreStore
			).getEntityRecords< MostUsedTerm >(
				'taxonomy',
				taxonomy.slug,
				DEFAULT_QUERY
			);
			return {
				_terms: mostUsedTerms,
				showTerms:
					( mostUsedTerms?.length ?? 0 ) >= MIN_MOST_USED_TERMS,
			};
		},
		[ taxonomy.slug ]
	);

	if ( ! showTerms ) {
		return null;
	}

	const terms = unescapeTerms( _terms );

	return (
		<div className="editor-post-taxonomies__flat-term-most-used">
			<BaseControl.VisualLabel
				as="h3"
				className="editor-post-taxonomies__flat-term-most-used-label"
			>
				{ taxonomy.labels.most_used }
			</BaseControl.VisualLabel>
			{ /*
			 * Disable reason: The `list` ARIA role is redundant but
			 * Safari+VoiceOver won't announce the list otherwise.
			 */
			/* eslint-disable jsx-a11y/no-redundant-roles */ }
			<ul
				role="list"
				className="editor-post-taxonomies__flat-term-most-used-list"
			>
				{ terms.map( ( term ) => (
					<li key={ term.id }>
						<WCButton
							__next40pxDefaultSize
							variant="link"
							onClick={ () => onSelect( term ) }
						>
							{ term.name }
						</WCButton>
					</li>
				) ) }
			</ul>
			{ /* eslint-enable jsx-a11y/no-redundant-roles */ }
		</div>
	);
}
