import type { BlockEditProps } from '@wordpress/blocks';
import {
	InspectorControls,
	useBlockProps,
	useBlockDisplayInformation,
	RichText,
} from '@wordpress/block-editor';
import { createBlock, getDefaultBlockName } from '@wordpress/blocks';
import {
	__experimentalToolsPanel as ToolsPanel,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
import { InputControl, Spinner, SwitchControl } from '@wordpress/ui';
import { useSelect } from '@wordpress/data';
import { decodeEntities } from '@wordpress/html-entities';
import { __ } from '@wordpress/i18n';
import { store as coreStore } from '@wordpress/core-data';
import { useToolsPanelDropdownMenuProps } from '../utils/hooks';
import usePostTerms from './use-post-terms';
import type {
	PostTermsAttributes,
	PostTermsContext,
	TaxonomySummary,
} from './types';

// Allowed formats for the prefix and suffix fields.
const ALLOWED_FORMATS = [
	'core/bold',
	'core/image',
	'core/italic',
	'core/link',
	'core/strikethrough',
	'core/text-color',
];

export default function PostTermsEdit( {
	attributes,
	clientId,
	context,
	isSelected,
	setAttributes,
	insertBlocksAfter,
}: BlockEditProps< PostTermsAttributes > & {
	context: PostTermsContext;
} ) {
	const { term, separator, prefix, suffix, isLink = true } = attributes;
	const { postId, postType } = context;

	const selectedTerm = useSelect(
		( select ) => {
			if ( ! term ) {
				return {} as TaxonomySummary;
			}
			const { getTaxonomy } = select( coreStore );
			const taxonomy = getTaxonomy( term ) as TaxonomySummary | undefined;
			return taxonomy?.visibility?.public ||
				taxonomy?.visibility?.publicly_queryable
				? taxonomy
				: ( {} as TaxonomySummary );
		},
		[ term ]
	);
	const isPubliclyQueryable = !! selectedTerm?.visibility?.publicly_queryable;
	const shouldLink = isLink && isPubliclyQueryable;
	const { postTerms, hasPostTerms, isLoading } = usePostTerms( {
		postId,
		term: selectedTerm,
	} );
	const hasPost = postId && postType;
	const blockInformation = useBlockDisplayInformation( clientId );
	const dropdownMenuProps = useToolsPanelDropdownMenuProps();
	const blockProps = useBlockProps( {
		className: term && `taxonomy-${ term }`,
	} );

	return (
		<>
			{ isPubliclyQueryable && (
				<InspectorControls>
					<ToolsPanel
						label={ __( 'Settings' ) }
						resetAll={ () => {
							setAttributes( { isLink: true } );
						} }
						dropdownMenuProps={ dropdownMenuProps }
					>
						<ToolsPanelItem
							hasValue={ () => ! isLink }
							label={ __( 'Make terms a link' ) }
							onDeselect={ () =>
								setAttributes( { isLink: true } )
							}
							isShownByDefault
						>
							<SwitchControl
								label={ __( 'Make terms a link' ) }
								onCheckedChange={ () =>
									setAttributes( { isLink: ! isLink } )
								}
								checked={ isLink }
							/>
						</ToolsPanelItem>
					</ToolsPanel>
				</InspectorControls>
			) }
			<InspectorControls group="advanced">
				<InputControl
					autoComplete="off"
					label={ __( 'Separator' ) }
					value={ separator || '' }
					onValueChange={ ( nextValue ) => {
						setAttributes( { separator: nextValue } );
					} }
					description={ __(
						'Enter character(s) used to separate terms.'
					) }
				/>
			</InspectorControls>
			<div { ...blockProps }>
				{ isLoading && hasPost && <Spinner /> }
				{ ! isLoading && ( isSelected || prefix ) && (
					<RichText
						identifier="prefix"
						allowedFormats={ ALLOWED_FORMATS }
						className="wp-block-post-terms__prefix"
						aria-label={ __( 'Prefix' ) }
						placeholder={ __( 'Prefix' ) + ' ' }
						value={ prefix }
						onChange={ ( value ) =>
							setAttributes( { prefix: value } )
						}
						tagName="span"
					/>
				) }
				{ ( ! hasPost || ! term ) && (
					<span>{ blockInformation!.title }</span>
				) }
				{ hasPost &&
					! isLoading &&
					hasPostTerms &&
					postTerms
						.map( ( postTerm ) =>
							shouldLink ? (
								<a
									key={ postTerm.id }
									href={ postTerm.link }
									onClick={ ( event ) =>
										event.preventDefault()
									}
									rel="tag"
								>
									{ decodeEntities( postTerm.name ) }
								</a>
							) : (
								<span key={ postTerm.id }>
									{ decodeEntities( postTerm.name ) }
								</span>
							)
						)
						.reduce( ( prev, curr ) => (
							<>
								{ prev }
								<span className="wp-block-post-terms__separator">
									{ separator || ' ' }
								</span>
								{ curr }
							</>
						) ) }
				{ hasPost &&
					! isLoading &&
					! hasPostTerms &&
					( selectedTerm?.labels?.no_terms ||
						__( 'Term items not found.' ) ) }
				{ ! isLoading && ( isSelected || suffix ) && (
					<RichText
						identifier="suffix"
						allowedFormats={ ALLOWED_FORMATS }
						className="wp-block-post-terms__suffix"
						aria-label={ __( 'Suffix' ) }
						placeholder={ ' ' + __( 'Suffix' ) }
						value={ suffix }
						onChange={ ( value ) =>
							setAttributes( { suffix: value } )
						}
						tagName="span"
						__unstableOnSplitAtEnd={
							insertBlocksAfter
								? () =>
										insertBlocksAfter(
											createBlock(
												getDefaultBlockName()!
											)
										)
								: undefined
						}
					/>
				) }
			</div>
		</>
	);
}
