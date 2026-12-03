import { __, _x, sprintf } from '@wordpress/i18n';
import { useSelect } from '@wordpress/data';
import { PanelBody, PanelRow } from '@wordpress/components';
import { Badge, Stack } from '@wordpress/ui';
import { privateApis as globalStylesEnginePrivateApis } from '@wordpress/global-styles-engine';
import EntityRecordItem from './entity-record-item';
import { STORE_NAME } from '../../name';
import { unlock } from '../../lock-unlock';
import type { store as coreStore } from '../../';
import type { EntitySavedStatesRecord, EntityTypeListProps } from './types';

const { getGlobalStylesChangeGroups } = unlock( globalStylesEnginePrivateApis );

interface GlobalStylesChangeItem {
	label: string;
	stateKeys: string[];
}

interface GlobalStylesChangeGroup {
	group: string;
	items: GlobalStylesChangeItem[];
}

interface ViewportChangeSection {
	viewportKey: string;
	items: Array< GlobalStylesChangeItem & { group: string } >;
}

const VIEWPORT_LABELS: Record< string, string > = {
	'@tablet': __( 'Tablet' ),
	'@mobile': __( 'Mobile' ),
};

const PSEUDO_STATE_LABELS: Record< string, string > = {
	':link': _x( 'Link', 'Name for the CSS pseudo-class selector' ),
	':any-link': _x( 'Any Link', 'Name for the CSS pseudo-class selector' ),
	':visited': _x( 'Visited', 'Name for the CSS pseudo-class selector' ),
	':hover': _x( 'Hover', 'Name for the CSS pseudo-class selector' ),
	':focus': _x( 'Focus', 'Name for the CSS pseudo-class selector' ),
	':focus-visible': _x(
		'Focus-visible',
		'Name for the CSS pseudo-class selector'
	),
	':active': _x( 'Active', 'Name for the CSS pseudo-class selector' ),
};

const VIEWPORT_ORDER = [ '', '@tablet', '@mobile' ];

function getViewportKey( stateKeys: string[] ): string {
	return stateKeys.find( ( key ) => key.startsWith( '@' ) ) || '';
}

function getPseudoStateKeys( stateKeys: string[] ): string[] {
	return stateKeys.filter( ( key ) => key.startsWith( ':' ) );
}

function getPseudoStateLabel( stateKey: string ): string {
	return PSEUDO_STATE_LABELS[ stateKey ] || stateKey.replace( /^[@:]/, '' );
}

/**
 * Returns the sentence that names one change in a group.
 *
 * @param group The change group: 'blocks', 'elements', 'settings' or 'styles'.
 * @param name  The change name, such as a block title.
 * @return The translated sentence.
 */
function getChangeSentence( group: string, name: string ): string {
	switch ( group ) {
		case 'blocks':
			return sprintf(
				// translators: %s: block name.
				__( '%s block.' ),
				name
			);
		case 'elements':
			return sprintf(
				// translators: %s: element name.
				__( '%s element.' ),
				name
			);
		case 'settings':
			return sprintf(
				// translators: %s: theme.json setting label.
				__( '%s settings.' ),
				name
			);
		case 'styles':
			return sprintf(
				// translators: %s: theme.json top-level styles label.
				__( '%s styles.' ),
				name
			);
		default:
			return sprintf(
				// translators: %s: global styles change label.
				__( '%s.' ),
				name
			);
	}
}

/**
 * Groups changes by viewport so device labels are not repeated as badges.
 * Pseudo states stay as badges beside the change they belong to.
 *
 * @param changeGroups Change groups from getGlobalStylesChangeGroups.
 */
function getViewportChangeSections(
	changeGroups: GlobalStylesChangeGroup[]
): ViewportChangeSection[] {
	const sectionsByViewport = new Map<
		string,
		ViewportChangeSection[ 'items' ]
	>();

	for ( const { group, items } of changeGroups ) {
		for ( const item of items ) {
			const viewportKey = getViewportKey( item.stateKeys );
			const existing = sectionsByViewport.get( viewportKey );

			if ( existing ) {
				existing.push( { ...item, group } );
				continue;
			}

			sectionsByViewport.set( viewportKey, [ { ...item, group } ] );
		}
	}

	const knownKeys = VIEWPORT_ORDER.filter( ( key ) =>
		sectionsByViewport.has( key )
	);
	const extraKeys = [ ...sectionsByViewport.keys() ]
		.filter( ( key ) => ! VIEWPORT_ORDER.includes( key ) )
		.sort();

	return [ ...knownKeys, ...extraKeys ].map( ( viewportKey ) => ( {
		viewportKey,
		items: sectionsByViewport.get( viewportKey )!,
	} ) );
}

function getEntityDescription(
	entity: string | undefined,
	count: number
): string | void {
	switch ( entity ) {
		case 'site':
			return 1 === count
				? __( 'This change will affect your whole site.' )
				: __( 'These changes will affect your whole site.' );
		case 'wp_template':
			return __(
				'This change will affect other parts of your site that use this template.'
			);
		case 'page':
		case 'post':
			return __( 'The following has been modified.' );
	}
}

function ChangeItem( {
	group,
	label,
	stateKeys,
}: {
	group: string;
	label: string;
	stateKeys: string[];
} ) {
	const pseudoStateKeys = getPseudoStateKeys( stateKeys );

	return (
		<li>
			<Stack direction="row" align="center" wrap="wrap" gap="xs">
				{ getChangeSentence( group, label ) }
				{ pseudoStateKeys.map( ( stateKey ) => (
					<Badge key={ stateKey }>
						{ getPseudoStateLabel( stateKey ) }
					</Badge>
				) ) }
			</Stack>
		</li>
	);
}

export function GlobalStylesChanges( {
	changeGroups,
}: {
	changeGroups: GlobalStylesChangeGroup[];
} ) {
	if ( ! changeGroups.length ) {
		return null;
	}

	/*
	 * Group by viewport so Tablet/Mobile labels appear once as section
	 * headings instead of repeating as badges on every row. Default-state
	 * changes stay under Custom styles with no heading. Pseudo states still
	 * use Badge from @wordpress/ui beside the change they belong to.
	 */
	const sections = getViewportChangeSections( changeGroups );

	return (
		<Stack
			className="entities-saved-states__changes"
			direction="column"
			gap="lg"
		>
			{ sections.map( ( { viewportKey, items } ) => (
				<Stack
					key={ viewportKey || 'default' }
					className="entities-saved-states__change-section"
					direction="column"
					gap="sm"
				>
					{ !! viewportKey && (
						<h4 className="entities-saved-states__change-section-title">
							{ VIEWPORT_LABELS[ viewportKey ] ||
								viewportKey.replace( /^@/, '' ) }
						</h4>
					) }
					<ul>
						{ items.map( ( item, index ) => (
							<ChangeItem
								key={ `${ item.group }-${ item.label }-${ item.stateKeys.join( '-' ) }-${ index }` }
								group={ item.group }
								label={ item.label }
								stateKeys={ item.stateKeys }
							/>
						) ) }
					</ul>
				</Stack>
			) ) }
		</Stack>
	);
}

function GlobalStylesDescription( {
	record,
}: {
	record: EntitySavedStatesRecord;
} ) {
	const { editedRecord, savedRecord } = useSelect(
		( select ) => {
			const { getEditedEntityRecord, getEntityRecord } =
				// The store is selected by name, which carries no store types.
				select( STORE_NAME as unknown as typeof coreStore );
			return {
				editedRecord: getEditedEntityRecord(
					record.kind,
					record.name,
					record.key
				),
				savedRecord: getEntityRecord(
					record.kind,
					record.name,
					record.key
				),
			};
		},
		[ record.kind, record.name, record.key ]
	);

	const changeGroups = getGlobalStylesChangeGroups(
		editedRecord,
		savedRecord,
		{
			maxResults: 10,
		}
	);

	return <GlobalStylesChanges changeGroups={ changeGroups } />;
}

function EntityDescription( {
	record,
	count,
}: {
	record: EntitySavedStatesRecord;
	count: number;
} ) {
	if ( 'globalStyles' === record?.name ) {
		return null;
	}
	const description = getEntityDescription( record?.name, count );
	return description ? <PanelRow>{ description }</PanelRow> : null;
}

export default function EntityTypeList( {
	list,
	unselectedEntities,
	setUnselectedEntities,
}: EntityTypeListProps ) {
	const count = list.length;
	const firstRecord = list[ 0 ];
	const entityConfig = useSelect(
		( select ) =>
			// The store is selected by name, which carries no store types.
			select( STORE_NAME as unknown as typeof coreStore ).getEntityConfig(
				firstRecord.kind,
				firstRecord.name
			),
		[ firstRecord.kind, firstRecord.name ]
	);

	let entityLabel = entityConfig.label;
	if ( firstRecord?.name === 'wp_template_part' ) {
		entityLabel =
			1 === count ? __( 'Template Part' ) : __( 'Template Parts' );
	}

	return (
		<PanelBody
			title={ entityLabel }
			initialOpen
			className="entities-saved-states__panel-body"
		>
			<EntityDescription record={ firstRecord } count={ count } />
			{ list.map( ( record ) => {
				return (
					<EntityRecordItem
						key={ record.key || record.property }
						record={ record }
						checked={
							! unselectedEntities.some(
								( elt ) =>
									elt.kind === record.kind &&
									elt.name === record.name &&
									elt.key === record.key &&
									elt.property === record.property
							)
						}
						onChange={ ( value ) =>
							setUnselectedEntities( record, value )
						}
					/>
				);
			} ) }
			{ 'globalStyles' === firstRecord?.name && (
				<GlobalStylesDescription record={ firstRecord } />
			) }
		</PanelBody>
	);
}
