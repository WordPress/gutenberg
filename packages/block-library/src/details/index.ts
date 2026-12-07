import { details as icon } from '@wordpress/icons';
import { __, sprintf } from '@wordpress/i18n';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import blockJson from './block.json';
import edit from './edit';
import save from './save';
import transforms from './transforms';
import type { DetailsAttributes } from './types';

const metadata = blockJson as BlockModule< DetailsAttributes >[ 'metadata' ];
const { name } = blockJson;
export { metadata, name };

const TEMPLATE: NonNullable<
	BlockModule< DetailsAttributes >[ 'settings' ]
>[ 'template' ] = [
	[
		'core/paragraph',
		{
			placeholder: __( 'Type / to add a hidden block' ),
		},
	],
];

export const settings: BlockModule< DetailsAttributes >[ 'settings' ] = {
	icon,
	template: TEMPLATE,
	example: {
		attributes: {
			summary: __( 'La Mancha' ),
			showContent: true,
		},
		innerBlocks: [
			{
				name: 'core/paragraph',
				attributes: {
					content: __(
						'In a village of La Mancha, the name of which I have no desire to call to mind, there lived not long since one of those gentlemen that keep a lance in the lance-rack, an old buckler, a lean hack, and a greyhound for coursing.'
					),
				},
			},
		],
	},
	__experimentalLabel( attributes, { context } ) {
		const { summary } = attributes;

		const customName = (
			attributes?.metadata as { name?: string } | undefined
		 )?.name;
		const hasSummary = ( summary?.trim().length as number ) > 0;

		// In the list view, use the block's summary as the label.
		// If the summary is empty, fall back to the default label.
		if ( context === 'list-view' && ( customName || hasSummary ) ) {
			return customName || summary;
		}

		if ( context === 'breadcrumb' && customName ) {
			return customName;
		}

		if ( context === 'accessibility' ) {
			return ! hasSummary
				? __( 'Details. Empty.' )
				: sprintf(
						/* translators: %s: accessibility text; summary title. */
						__( 'Details. %s' ),
						summary!
					);
		}

		return undefined;
	},
	save,
	edit,
	transforms,
};

export const init = () =>
	initBlock( {
		name,
		metadata,
		settings,
	} );
