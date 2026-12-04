import { useMemo, useState } from '@wordpress/element';
import { decodeEntities } from '@wordpress/html-entities';
import { __experimentalBlockPatternsList as BlockPatternsList } from '@wordpress/block-editor';
import { Modal, SearchControl } from '@wordpress/components';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components -- Intentional early adoption of the new Menu, pending WordPress/gutenberg#76135.
	Menu,
} from '@wordpress/ui';
import { __ } from '@wordpress/i18n';
import { useDispatch } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { parse } from '@wordpress/blocks';
import { useAvailableTemplates, useEditedPostContext } from './hooks';
import type { TemplateRecord } from './hooks';
import { searchTemplates } from '../../utils/search-templates';

export function SwapTemplateModal( {
	onRequestClose,
	onSelect,
	includeDefaultTemplate = true,
}: {
	onRequestClose: () => void;
	onSelect?: () => void;
	includeDefaultTemplate?: boolean;
} ) {
	const { postType, postId } = useEditedPostContext();
	const { editEntityRecord } = useDispatch( coreStore );
	const onTemplateSelect = async ( template: {
		name: string;
		isDefault?: boolean;
	} ) => {
		if ( ! postType || ! postId ) {
			return;
		}
		editEntityRecord(
			'postType',
			postType,
			postId,
			// Since we append the default template we need to properly
			// update to an empty string.
			{ template: template.isDefault ? '' : template.name },
			{ undoIgnore: true }
		);
		onRequestClose();
		onSelect?.();
	};
	return (
		<Modal
			title={ __( 'Choose a template' ) }
			onRequestClose={ onRequestClose }
			overlayClassName="editor-post-template__swap-template-modal"
			isFullScreen
		>
			<div className="editor-post-template__swap-template-modal-content">
				<TemplatesList
					onSelect={ onTemplateSelect }
					includeDefaultTemplate={ includeDefaultTemplate }
				/>
			</div>
		</Modal>
	);
}

export default function SwapTemplateButton( {
	onClick,
	includeDefaultTemplate = true,
}: {
	onClick: () => void;
	includeDefaultTemplate?: boolean;
} ) {
	const availableTemplates = useAvailableTemplates( {
		includeDefaultTemplate,
	} );

	return (
		<Menu.Item
			disabled={ ! availableTemplates || ! availableTemplates.length }
			onClick={ onClick }
		>
			<Menu.ItemLabel>{ __( 'Change template' ) }</Menu.ItemLabel>
		</Menu.Item>
	);
}

function TemplatesList( {
	onSelect,
	includeDefaultTemplate,
}: {
	onSelect: ( template: { name: string; isDefault?: boolean } ) => void;
	includeDefaultTemplate: boolean;
} ) {
	const [ searchValue, setSearchValue ] = useState( '' );
	const availableTemplates = useAvailableTemplates( {
		includeDefaultTemplate,
	} );
	const templatesAsPatterns = useMemo(
		() =>
			( ( availableTemplates || [] ) as TemplateRecord[] ).map(
				( template ) => ( {
					name: template.slug,
					blocks: parse( template.content.raw ),
					title: decodeEntities( template.title.rendered ),
					id: template.id,
					isDefault: template.isDefault,
				} )
			),
		[ availableTemplates ]
	);

	const filteredBlockTemplates = useMemo( () => {
		return searchTemplates( templatesAsPatterns, searchValue );
	}, [ templatesAsPatterns, searchValue ] );

	return (
		<>
			<SearchControl
				onChange={ setSearchValue }
				value={ searchValue }
				label={ __( 'Search' ) }
				placeholder={ __( 'Search' ) }
				className="editor-post-template__swap-template-search"
			/>
			<BlockPatternsList
				label={ __( 'Templates' ) }
				blockPatterns={ filteredBlockTemplates }
				onClickPattern={ onSelect }
			/>
		</>
	);
}
