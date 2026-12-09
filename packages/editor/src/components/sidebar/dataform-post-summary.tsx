import { __ } from '@wordpress/i18n';
import { useDispatch, useSelect, useRegistry } from '@wordpress/data';
import { store as coreDataStore } from '@wordpress/core-data';
import { DataForm, type Field, type Form } from '@wordpress/dataviews';
import { Notice, Stack } from '@wordpress/ui';
import { useMemo } from '@wordpress/element';
import { useViewConfig } from '@wordpress/views';
import type { FunctionComponent, ReactNode } from 'react';
import PostCardPanel from '../post-card-panel';
import PluginPostStatusInfo from '../plugin-post-status-info';
import PostPanelSection from '../post-panel-section';
import { store as editorStore } from '../../store';
import PostTrash from '../post-trash';
import { usePostTemplatePanelMode } from '../post-template/hooks';
import { useFields } from '../../dataviews/fields-loader';
import revisionsField from '../../dataviews/fields/revisions';
import {
	EDITOR_INTENT_SUGGEST,
	SUGGEST_LOCKED_POST_FIELDS,
	SUGGEST_PROPOSABLE_POST_FIELDS,
} from '../../store/constants';
import { unlock } from '../../lock-unlock';
import readingSettingsField from '../../dataviews/fields/reading-settings';

const EMPTY_FORM: Form = { layout: { type: 'panel' }, fields: [] };

/**
 * Whether a summary field stays editable while suggesting: one Suggestion
 * mode holds as a proposal, or one that does not edit the post at all.
 *
 * @param id Field id.
 * @return Whether the field stays editable.
 */
function isProposableWhileSuggesting( id: string ): boolean {
	return (
		( SUGGEST_PROPOSABLE_POST_FIELDS as readonly string[] ).includes(
			id
		) || [ 'post-content-info' ].includes( id )
	);
}
const VIEW_CONFIG_FIELDS = [ 'form' ];

/**
 * Bridges the legacy editor-panel visibility controls onto the DataForm summary,
 * returning the form with the hidden fields removed. The new inspector has no
 * concept of the Preferences → Panels switches or of `removeEditorPanel`, so we
 * reproduce their effect on the form.
 *
 * @param form The DataForm summary form configuration.
 * @return The form with the hidden fields removed.
 */
function useInspectorPanelVisibility( form: Form ): Form {
	const {
		isPostStatusRemoved,
		featuredImageEnabled,
		excerptEnabled,
		discussionEnabled,
		pageAttributesEnabled,
	} = useSelect( ( select ) => {
		const { isEditorPanelRemoved, isEditorPanelEnabled } =
			select( editorStore );
		return {
			isPostStatusRemoved: isEditorPanelRemoved( 'post-status' ),
			featuredImageEnabled: isEditorPanelEnabled( 'featured-image' ),
			excerptEnabled: isEditorPanelEnabled( 'post-excerpt' ),
			discussionEnabled: isEditorPanelEnabled( 'discussion-panel' ),
			pageAttributesEnabled: isEditorPanelEnabled( 'page-attributes' ),
		};
	}, [] );

	const visibleForm = useMemo( () => {
		if ( ! form.fields?.length ) {
			return form;
		}
		// `featured_media`/`excerpt` are their own top-level panels and
		// `post-content-info` is always shown, so they survive. Everything else
		// belongs to the `post-status` summary panel: `discussion`/`parent` honor
		// their own switch, but every one of them is hidden while the `post-status`
		// panel is removed.
		const visibilityById: Record< string, boolean > = {
			featured_media: featuredImageEnabled,
			excerpt: excerptEnabled,
			'post-content-info': true,
			reading_settings: true,
			discussion: discussionEnabled && ! isPostStatusRemoved,
			parent: pageAttributesEnabled && ! isPostStatusRemoved,
		};
		const isFieldVisible = ( id: string ) =>
			id in visibilityById ? visibilityById[ id ] : ! isPostStatusRemoved;
		// Recurse into `children` so a panel-tied field is dropped wherever it
		// sits in the form: the PHP view-config filter can nest such a field
		// inside another field's group.
		type FormFieldEntry = NonNullable< Form[ 'fields' ] >[ number ];
		const filterFields = ( fields: FormFieldEntry[] ): FormFieldEntry[] =>
			fields.reduce< FormFieldEntry[] >( ( acc, field ) => {
				const id = typeof field === 'string' ? field : field.id;
				if ( ! isFieldVisible( id ) ) {
					return acc;
				}
				if (
					typeof field !== 'string' &&
					'children' in field &&
					Array.isArray( field.children )
				) {
					const children = filterFields( field.children );
					// A group whose children were all removed would render as
					// an empty panel, so drop it too.
					if ( ! children.length ) {
						return acc;
					}
					acc.push( { ...field, children } as FormFieldEntry );
					return acc;
				}
				acc.push( field );
				return acc;
			}, [] );
		return { ...form, fields: filterFields( form.fields ) };
	}, [
		form,
		isPostStatusRemoved,
		featuredImageEnabled,
		excerptEnabled,
		discussionEnabled,
		pageAttributesEnabled,
	] );

	return visibleForm;
}

// Some post types expose summary fields that edit entities other than the one
// being edited. Keyed by the post type that needs them, the related records are
// merged into the form data under a `${ kind }_${ name }` namespace key so that
// a single DataForm can read and write all of them, and edits to those keys are
// routed back to their entity.
//
// The fields themselves are namespace-agnostic: they read and write a plain
// record. The `fields` list ties each one to the entity it edits, and this
// component overrides their `getValue`/`setValue`/`render` to operate on the
// namespaced record, plus their `isVisible` to only show where that record is
// present (e.g. the `home`/`index` template summary).
//
// Currently only `wp_template` uses this: `posts_per_page` and
// `default_comment_status` target `root/site`, and `posts_page_title` targets
// the posts page (the `page` assigned as `page_for_posts`).
interface EntityConfig {
	kind: string;
	name: string;
	getId?: ( select: ReturnType< typeof useRegistry >[ 'select' ] ) => unknown;
	fields: string[];
	isVisible: ( item: Record< string, any > ) => boolean;
}

const ENTITIES: Record< string, Record< string, EntityConfig > > = {
	wp_template: {
		root_site: {
			kind: 'root',
			name: 'site',
			fields: [ 'posts_per_page', 'default_comment_status' ],
			isVisible: ( item ) =>
				[ 'home', 'index' ].includes( item.slug ?? '' ),
		},
		posttype_page: {
			kind: 'postType',
			name: 'page',
			getId: ( select ) =>
				(
					select( coreDataStore ).getEditedEntityRecord(
						'root',
						'site'
					) as { page_for_posts?: number } | undefined
				 )?.page_for_posts,
			fields: [ 'posts_page_title' ],
			isVisible: ( item ) =>
				[ 'home', 'index' ].includes( item.slug ?? '' ),
		},
	},
};

// Rebinds a namespace-agnostic field to the namespaced record it edits. Every
// field callback that receives the form `item` is redirected to the
// `item[ namespace ]` sub-record so the field operates on its own entity:
// `getValue`/`setValue`/`render` here, and the rest indirectly because they all
// funnel through the (remapped) `getValue` (default `render`, `getValueFormatted`
// and `isValid` range/`custom` validation). Edits are wrapped back under the
// namespace key. The caller-supplied `isVisible` encodes entity-specific
// conditions (e.g. only for `home`/`index` templates); the generic guard
// `!! item[ namespace ]` ensures the field is hidden when the sub-record
// hasn't been fetched.
function bindFieldToNamespace(
	field: Field< Record< string, any > >,
	namespace: string,
	isVisible: ( item: Record< string, any > ) => boolean = () => true
): Field< Record< string, any > > {
	const subItem = ( item: Record< string, any > ) =>
		item?.[ namespace ] ?? {};
	return {
		...field,
		getValue: ( { item } ) =>
			field.getValue
				? field.getValue( { item: subItem( item ) } )
				: subItem( item )[ field.id ],
		setValue: ( { item, value } ) => ( {
			[ namespace ]: field.setValue!( { item: subItem( item ), value } ),
		} ),
		render: field.render
			? ( props ) =>
					( field.render as FunctionComponent< typeof props > )( {
						...props,
						item: subItem( props.item ),
					} )
			: undefined,
		isVisible: ( item ) => isVisible( item ) && !! item[ namespace ],
	};
}

export default function DataFormPostSummary( {
	onActionPerformed,
}: {
	onActionPerformed?: ( actionId: string, items: unknown[] ) => void;
} ) {
	const {
		postType,
		postId,
		isPostStatusRemoved,
		availableTemplates,
		isSuggesting,
	} = useSelect( ( select ) => {
		const {
			getCurrentPostType,
			getCurrentPostId,
			isEditorPanelRemoved,
			getEditorSettings,
		} = select( editorStore );
		const _availableTemplates = select( coreDataStore ).getCurrentTheme()
			?.is_block_theme
			? null
			: ( getEditorSettings().availableTemplates ?? null );
		return {
			postType: getCurrentPostType(),
			postId: getCurrentPostId(),
			isPostStatusRemoved: isEditorPanelRemoved( 'post-status' ),
			availableTemplates: _availableTemplates,
			// `getEditorIntent` is private while Suggest mode is experimental.
			isSuggesting:
				unlock( select( editorStore ) ).getEditorIntent() ===
				EDITOR_INTENT_SUGGEST,
		};
	}, [] );
	const { form: formConfig } = useViewConfig( {
		kind: 'postType',
		name: postType!,
		fields: VIEW_CONFIG_FIELDS,
	} );
	// Bridge the legacy editor-panel visibility (Preferences → Panels and
	// programmatic panel removal) onto the form by dropping hidden fields.
	const form = useInspectorPanelVisibility( formConfig ?? EMPTY_FORM );
	const record = useSelect(
		( select ) => {
			if ( ! postType || ! postId ) {
				return null;
			}
			return select( coreDataStore ).getEditedEntityRecord(
				'postType',
				postType,
				postId
			);
		},
		[ postType, postId ]
	);

	const templatePanelMode = usePostTemplatePanelMode();

	const entityRecords = useSelect(
		( select ) => {
			const { getEditedEntityRecord, canUser } = select( coreDataStore );

			const records: Record< string, unknown > = {};

			// Other entities the current post type needs merged into its form.
			for ( const [ namespace, entity ] of Object.entries(
				ENTITIES[ postType! ] ?? {}
			) ) {
				if (
					! canUser( 'read', {
						kind: entity.kind,
						name: entity.name,
					} )
				) {
					continue;
				}
				const id = entity.getId ? entity.getId( select ) : undefined;
				// Entities resolved through another record need a valid id.
				if ( entity.getId && ! id ) {
					continue;
				}
				records[ namespace ] = getEditedEntityRecord(
					entity.kind,
					entity.name,
					id as string | number
				);
			}

			return records;
		},
		[ postType ]
	);

	// Merge the supplementary data onto the record.
	const data = useMemo( () => {
		if ( ! record ) {
			return record;
		}
		const extra: Record< string, unknown > = { ...entityRecords };
		if ( availableTemplates && Object.keys( availableTemplates ).length ) {
			extra.available_templates = availableTemplates;
		}
		return { ...record, ...extra };
	}, [ record, entityRecords, availableTemplates ] );

	const { editEntityRecord } = useDispatch( coreDataStore );
	const { editPost } = useDispatch( editorStore );
	const registry = useRegistry();

	// Map of namespaced field id to the namespace key its entity is merged under.
	const fieldNamespaces = useMemo( () => {
		const map: Record< string, string > = {};
		for ( const [ namespace, entity ] of Object.entries(
			ENTITIES[ postType! ] ?? {}
		) ) {
			for ( const id of entity.fields ?? [] ) {
				map[ id ] = namespace;
			}
		}
		return map;
	}, [ postType ] );

	// The actions this panel needs are registered by `usePostActions`, which
	// `PostCardPanel` reaches through `PostActions`.
	const {
		fields: _fields,
		isLoading: isLoadingFields,
		error: fieldsError,
	} = useFields( { kind: 'postType', name: postType! } );
	const fields = useMemo(
		() =>
			( _fields as Field< Record< string, any > >[] | undefined )
				?.map( ( field ) => {
					const namespace = fieldNamespaces[ field.id ];
					if ( namespace ) {
						const bound = bindFieldToNamespace(
							field,
							namespace,
							ENTITIES[ postType! ]?.[ namespace ]?.isVisible
						);
						// Site settings (and the posts page title) are not
						// part of the post, so a suggestion cannot propose
						// them. See issue #73411.
						return isSuggesting
							? { ...bound, readOnly: true }
							: bound;
					}
					// A status change is an editorial decision the suggestion
					// layer has no way to hold as pending, so Suggest mode
					// shows it without offering to change it. See issue
					// #73411 (F-15).
					if ( field.id === 'status' && isSuggesting ) {
						return { ...field, readOnly: true };
					}
					/*
					 * Every other post setting is read-only while suggesting:
					 * the store refuses an edit it cannot hold as a proposal,
					 * so the form should not offer one. See issue #73411.
					 */
					if (
						isSuggesting &&
						! isProposableWhileSuggesting( field.id )
					) {
						return { ...field, readOnly: true };
					}
					if ( field.id === 'template' ) {
						// `usePostTemplatePanelMode` is reused in the Post Template panel to match
						// the existing behavior. If the panel rendered nothing we should exclude the
						// template field from the form.
						if ( ! templatePanelMode ) {
							return null;
						}
						// In classic themes without available templates we need to make the field read-only.
						if (
							templatePanelMode === 'classic' &&
							Object.keys( availableTemplates ?? {} ).length === 0
						) {
							return {
								...field,
								readOnly: true,
								render: () => __( 'Default template' ),
							};
						}
						return field;
					}
					return field;
				} )
				.filter( ( f ): f is Field< Record< string, any > > =>
					Boolean( f )
				)
				// Editor-only fields, injected here rather than registered on
				// the server: `revisions` switches the editor to its revisions
				// view and `reading_settings` checks the template being edited,
				// so both read the editor store, which the script modules of
				// `@wordpress/core-fields` cannot import.
				//
				// Their ids are already in the form configurations the server
				// builds (`revisions` in the default post type form and in the
				// `wp_block`, `wp_template_part`, and `wp_template` ones,
				// `reading_settings` in the `wp_template` one), yet nothing
				// registers a field for them: every other consumer of those forms
				// drops the ids for want of a field.
				.concat(
					revisionsField as Field< Record< string, any > >,
					readingSettingsField as Field< Record< string, any > >
				),
		[
			_fields,
			templatePanelMode,
			availableTemplates,
			fieldNamespaces,
			postType,
			isSuggesting,
		]
	);

	const onChange = ( edits: Record< string, unknown > ) => {
		// Route edits that target another entity (merged in under a namespace)
		// back to that entity; collect the rest for the post being edited.
		const entities = ENTITIES[ postType! ] ?? {};
		const baseEdits: Record< string, unknown > = {};
		for ( const [ key, value ] of Object.entries( edits ) ) {
			const entity = entities[ key ];
			if ( entity ) {
				// Resolve the id the same way it was resolved to read the
				// record, so the save targets the right entity regardless of
				// its key field (`undefined` for the `root/site` singleton).
				const id = entity.getId
					? entity.getId( registry.select )
					: undefined;
				editEntityRecord(
					entity.kind,
					entity.name,
					id as string | number,
					value as Record< string, unknown >
				);
			} else {
				baseEdits[ key ] = value;
			}
		}

		if ( ! Object.keys( baseEdits ).length ) {
			return;
		}

		/*
		 * `editPost` owns the Suggest-mode refusal, but this panel writes to
		 * the entity directly and so never reaches it. `readOnly` on the status
		 * field keeps the control from offering the change; this keeps a form
		 * that doesn't go through that control - a different layout, a
		 * plugin-supplied field config - from writing the status anyway. The
		 * whole call is dropped rather than the one key, because the co-dependent
		 * `date` and `password` edits that come with it are derived from the
		 * status.
		 */
		if (
			isSuggesting &&
			SUGGEST_LOCKED_POST_FIELDS.some(
				( key ) =>
					key in baseEdits &&
					baseEdits[ key ] !==
						( record as Record< string, unknown > | undefined )?.[
							key
						]
			)
		) {
			return;
		}

		/*
		 * While suggesting, the post's own edits go through `editPost`, which
		 * holds proposable fields as proposals and refuses the rest. A direct
		 * entity write would only be refused.
		 */
		if ( isSuggesting ) {
			editPost( baseEdits );
			return;
		}

		editEntityRecord( 'postType', postType!, postId!, baseEdits );
	};
	return (
		<PostPanelSection className="editor-post-summary">
			<Stack direction="column" gap="lg">
				<PostCardPanel
					postType={ postType! }
					postId={ postId! }
					onActionPerformed={ onActionPerformed }
				/>
				{ fieldsError && (
					<Notice.Root intent="error" role="alert">
						<Notice.Description>
							{ fieldsError.message }
						</Notice.Description>
					</Notice.Root>
				) }
				{ /* A form built from no fields renders nothing but its
				     panel chrome, so it waits for the fields to arrive. */ }
				{ ! isLoadingFields && ! fieldsError && (
					<DataForm
						data={ data as Record< string, any > }
						fields={ fields! }
						form={ form }
						onChange={ onChange }
					/>
				) }
				{ ! isPostStatusRemoved && (
					<>
						<PluginPostStatusInfo.Slot>
							{ ( fills ) =>
								( fills as ReactNode[] ).length > 0 && (
									<Stack direction="column" gap="xs">
										{ fills }
									</Stack>
								)
							}
						</PluginPostStatusInfo.Slot>
						<PostTrash onActionPerformed={ onActionPerformed } />
					</>
				) }
			</Stack>
		</PostPanelSection>
	);
}
