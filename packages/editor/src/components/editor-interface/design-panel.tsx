/**
 * The Document tab's Design view: how the document looks, picked from
 * visual options. A page or post picks its template; a template or template
 * part picks a pattern that replaces its content.
 */
import { __experimentalBlockPatternsList as BlockPatternsList } from '@wordpress/block-editor';
import { parse, serialize } from '@wordpress/blocks';
import { store as coreStore } from '@wordpress/core-data';
import { useDispatch, useSelect } from '@wordpress/data';
import { useMemo, useState } from '@wordpress/element';
import { decodeEntities } from '@wordpress/html-entities';
import { __ } from '@wordpress/i18n';
import {
	// The layout is built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	Button,
	Text,
} from '@wordpress/ui';
import { store as editorStore } from '../../store';
import {
	TEMPLATE_PART_POST_TYPE,
	TEMPLATE_POST_TYPE,
} from '../../store/constants';
import {
	useAllowSwitchingTemplates,
	useCurrentTemplateSlug,
	useEditedPostContext,
	usePostTemplatePanelMode,
} from '../post-template/hooks';
import CreateNewTemplateModal from '../post-template/create-new-template-modal';
import { useAvailablePatterns } from '../post-transform-panel/hooks';

type DesignKind = 'templates' | 'patterns' | null;

interface PatternLike {
	name: string;
	title: string;
	description?: string;
	blocks: ReturnType< typeof parse >;
	isCurrent?: boolean;
}

interface TemplateRecord {
	id: string;
	slug: string;
	is_custom?: boolean;
	title?: { rendered?: string };
	content?: { raw?: string };
}

/**
 * What the Design view lists for the document: templates for a page or
 * post, patterns for a template or template part, or nothing.
 */
export function useDesignKind(): DesignKind {
	const templateMode = usePostTemplatePanelMode();
	const { postType, area, name, slug } = useSelect( ( select ) => {
		const { getCurrentPostType, getCurrentPostId } = select( editorStore );
		const type = getCurrentPostType();
		const record = select( coreStore ).getEditedEntityRecord(
			'postType',
			type as string,
			getCurrentPostId() as string
		) as { area?: string; name?: string; slug?: string } | undefined;
		return {
			postType: type,
			area: record?.area,
			name: record?.name,
			slug: record?.slug,
		};
	}, [] );
	const patterns = useAvailablePatterns( { area, name, slug } );
	if (
		postType === TEMPLATE_POST_TYPE ||
		postType === TEMPLATE_PART_POST_TYPE
	) {
		return patterns?.length ? 'patterns' : null;
	}
	return templateMode === 'block-theme' ? 'templates' : null;
}

function Intro( { children }: { children: string } ) {
	return (
		<Text variant="body-md" className="editor-design-panel__intro">
			{ children }
		</Text>
	);
}

/**
 * A page's or post's templates: the current one first, then the others it
 * can switch to.
 */
function TemplateDesign() {
	const { postType, postId } = useEditedPostContext();
	const canCreateTemplate = useSelect(
		( select ) =>
			!! select( coreStore ).canUser( 'create', {
				kind: 'postType',
				name: 'wp_template',
			} ),
		[]
	);
	const allowSwitching = useAllowSwitchingTemplates();
	const assignedSlug = useCurrentTemplateSlug();
	const { templates, defaultTemplate } = useSelect(
		( select ) => {
			const {
				getEntityRecords,
				getDefaultTemplateId,
				getEntityRecord,
				getEditedEntityRecord,
			} = select( coreStore );
			const postSlug = (
				getEditedEntityRecord(
					'postType',
					postType as string,
					postId as string
				) as { slug?: string } | undefined
			 )?.slug;
			let defaultSlug;
			if ( postSlug ) {
				defaultSlug =
					postType === 'page'
						? `page-${ postSlug }`
						: `single-${ postType }-${ postSlug }`;
			} else {
				defaultSlug =
					postType === 'page' ? 'page' : `single-${ postType }`;
			}
			const defaultId = getDefaultTemplateId( { slug: defaultSlug } );
			return {
				templates: getEntityRecords( 'postType', 'wp_template', {
					per_page: -1,
					post_type: postType,
				} ) as TemplateRecord[] | null,
				defaultTemplate: defaultId
					? ( getEntityRecord(
							'postType',
							'wp_template',
							defaultId
						) as TemplateRecord | undefined )
					: undefined,
			};
		},
		[ postType, postId ]
	);

	// A fixed order, the default first and then the custom templates, so
	// the list doesn't move when the choice changes; the one in use is
	// marked where it sits.
	const options: PatternLike[] = useMemo( () => {
		if ( ! allowSwitching ) {
			return [];
		}
		const items: Array< TemplateRecord & { isDefault?: boolean } > = [
			...( defaultTemplate
				? [ { ...defaultTemplate, isDefault: true } ]
				: [] ),
			...( templates || [] ).filter(
				( item ) =>
					item.is_custom &&
					item.id !== defaultTemplate?.id &&
					!! item.content?.raw
			),
		];
		return items.map( ( item ) => {
			const isCurrent = item.isDefault
				? ! assignedSlug
				: item.slug === assignedSlug;
			const title = decodeEntities( item.title?.rendered ?? '' );
			return {
				name: item.isDefault ? '' : item.slug,
				title,
				// Read out with the title, and the hook for the ring that marks it.
				description: isCurrent ? __( 'In use.' ) : undefined,
				blocks: parse( item.content?.raw ?? '' ),
				isCurrent,
			};
		} );
	}, [ allowSwitching, templates, defaultTemplate, assignedSlug ] );

	const { editEntityRecord } = useDispatch( coreStore );
	const [ isCreateModalOpen, setIsCreateModalOpen ] = useState( false );

	return (
		<div className="editor-design-panel is-template-list">
			<div className="editor-design-panel__body">
				<Intro>{ __( 'Choose the template this page uses.' ) }</Intro>
				<BlockPatternsList
					label={ __( 'Templates' ) }
					blockPatterns={ options }
					onClickPattern={ ( option ) => {
						const { name, isCurrent } = option as PatternLike;
						if ( isCurrent ) {
							return;
						}
						editEntityRecord(
							'postType',
							postType as string,
							postId as number,
							// The default template's name is empty: it's
							// assigned by assigning none.
							{ template: name },
							{ undoIgnore: true }
						);
					} }
				/>
			</div>
			{ canCreateTemplate && (
				<div className="editor-design-panel__footer">
					<Button
						variant="outline"
						size="compact"
						onClick={ () => setIsCreateModalOpen( true ) }
					>
						{ __( 'Create new template' ) }
					</Button>
				</div>
			) }
			{ isCreateModalOpen && (
				<CreateNewTemplateModal
					onClose={ () => setIsCreateModalOpen( false ) }
				/>
			) }
		</div>
	);
}

/**
 * Patterns that replace a template's or template part's content.
 */
function PatternDesign() {
	const { postType, postId, area, name, slug } = useSelect( ( select ) => {
		const { getCurrentPostType, getCurrentPostId } = select( editorStore );
		const type = getCurrentPostType() as string;
		const id = getCurrentPostId() as string;
		const record = select( coreStore ).getEditedEntityRecord(
			'postType',
			type,
			id
		) as { area?: string; name?: string; slug?: string } | undefined;
		return {
			postType: type,
			postId: id,
			area: record?.area,
			name: record?.name,
			slug: record?.slug,
		};
	}, [] );
	const patterns = useAvailablePatterns( { area, name, slug } );
	const { editEntityRecord } = useDispatch( coreStore );
	const isPart = postType === TEMPLATE_PART_POST_TYPE;
	return (
		<div className="editor-design-panel">
			<Intro>
				{ isPart
					? __(
							'Choosing a design replaces this template part everywhere it’s used.'
						)
					: __(
							'Choosing a design replaces this template for every page that uses it.'
						) }
			</Intro>
			<BlockPatternsList
				label={ __( 'Designs' ) }
				blockPatterns={ patterns }
				onClickPattern={ ( pattern: { blocks: unknown[] } ) =>
					editEntityRecord( 'postType', postType, postId, {
						blocks: pattern.blocks,
						content: serialize(
							pattern.blocks as Parameters<
								typeof serialize
							>[ 0 ]
						),
					} )
				}
				showTitlesAsTooltip
			/>
		</div>
	);
}

/**
 * The Design view, for what the document is.
 */
export default function DesignPanel() {
	const kind = useDesignKind();
	if ( kind === 'templates' ) {
		return <TemplateDesign />;
	}
	if ( kind === 'patterns' ) {
		return <PatternDesign />;
	}
	return null;
}
