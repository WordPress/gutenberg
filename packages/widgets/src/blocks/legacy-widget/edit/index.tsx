import clsx from 'clsx';
import {
	useBlockProps,
	BlockControls,
	InspectorControls,
	BlockIcon,
	privateApis as blockEditorPrivateApis,
} from '@wordpress/block-editor';
import { Flex, FlexBlock, Spinner as WCSpinner } from '@wordpress/components';
import { brush as brushIcon } from '@wordpress/icons';
import { __ } from '@wordpress/i18n';
import { useState, useCallback } from '@wordpress/element';
import { useEntityRecord } from '@wordpress/core-data';
import { Spinner, Stack, Text } from '@wordpress/ui';
import type { BlockEditProps } from '@wordpress/blocks';
import type { LegacyWidgetAttributes } from '../types';
import WidgetTypeSelector from './widget-type-selector';
import InspectorCard from './inspector-card';
import Form from './form';
import Preview from './preview';
import NoPreview from './no-preview';
import ConvertToBlocksButton from './convert-to-blocks-button';
import { unlock } from '../../../lock-unlock';

const { Placeholder } = unlock( blockEditorPrivateApis );

interface LegacyWidgetEditProps extends BlockEditProps< LegacyWidgetAttributes > {
	isWide?: boolean;
}

interface WidgetTypeRecord {
	name?: string;
	description?: string;
	id?: string;
	is_multi?: boolean;
	[ key: string ]: unknown;
}

export default function Edit( props: LegacyWidgetEditProps ) {
	const { id, idBase } = props.attributes;
	const { isWide = false } = props;

	const blockProps = useBlockProps( {
		className: clsx( {
			'is-wide-widget': isWide,
		} ),
	} );

	return (
		<div { ...blockProps }>
			{ ! id && ! idBase ? (
				<Empty { ...props } />
			) : (
				<NotEmpty { ...props } />
			) }
		</div>
	);
}

function Empty( {
	attributes: { id, idBase },
	setAttributes,
}: Pick< LegacyWidgetEditProps, 'attributes' | 'setAttributes' > ) {
	return (
		<Placeholder
			icon={ <BlockIcon icon={ brushIcon } /> }
			label={ __( 'Legacy Widget' ) }
		>
			<Flex>
				<FlexBlock>
					<WidgetTypeSelector
						selectedId={ id ?? idBase }
						onSelect={ ( { selectedId, isMulti } ) => {
							if ( ! selectedId ) {
								setAttributes( {
									id: null,
									idBase: null,
									instance: null,
								} );
							} else if ( isMulti ) {
								setAttributes( {
									id: null,
									idBase: selectedId,
									instance: {},
								} );
							} else {
								setAttributes( {
									id: selectedId,
									idBase: null,
									instance: null,
								} );
							}
						} }
					/>
				</FlexBlock>
			</Flex>
		</Placeholder>
	);
}

function NotEmpty( {
	attributes: { id, idBase, instance },
	setAttributes,
	clientId,
	isSelected,
	isWide = false,
}: LegacyWidgetEditProps ) {
	const [ hasPreview, setHasPreview ] = useState< boolean | null >( null );

	const widgetTypeId = ( id ?? idBase )!;
	const { record: widgetType, hasResolved: hasResolvedWidgetType } =
		useEntityRecord< WidgetTypeRecord >(
			'root',
			'widgetType',
			widgetTypeId
		);

	const setInstance = useCallback(
		( nextInstance: Record< string, unknown > ) => {
			setAttributes( { instance: nextInstance } );
		},
		[]
	);

	if ( ! widgetType && hasResolvedWidgetType ) {
		return (
			<Placeholder
				icon={ <BlockIcon icon={ brushIcon } /> }
				label={ __( 'Legacy Widget' ) }
			>
				{ __( 'Widget is missing.' ) }
			</Placeholder>
		);
	}

	if ( ! hasResolvedWidgetType ) {
		return (
			<Placeholder>
				<WCSpinner />
			</Placeholder>
		);
	}

	const mode = idBase && ! isSelected ? 'preview' : 'edit';

	return (
		<>
			{ idBase === 'text' && (
				<BlockControls group="other">
					<ConvertToBlocksButton
						clientId={ clientId }
						rawInstance={ instance!.raw! }
					/>
				</BlockControls>
			) }

			<InspectorControls>
				<InspectorCard
					name={ widgetType!.name }
					description={ widgetType!.description }
				/>
			</InspectorControls>

			<Form
				title={ widgetType!.name }
				isVisible={ mode === 'edit' }
				id={ id }
				idBase={ idBase }
				instance={ instance }
				isWide={ isWide }
				onChangeInstance={ setInstance }
				onChangeHasPreview={ setHasPreview }
			/>

			{ idBase && (
				<>
					{ hasPreview === null && mode === 'preview' && (
						<Placeholder>
							<Stack align="center" gap="sm">
								<Spinner />
								<Text>{ __( 'Loading preview…' ) }</Text>
							</Stack>
						</Placeholder>
					) }
					{ hasPreview === true && (
						<Preview
							idBase={ idBase }
							instance={ instance }
							isVisible={ mode === 'preview' }
						/>
					) }
					{ hasPreview === false && mode === 'preview' && (
						<NoPreview name={ widgetType!.name } />
					) }
				</>
			) }
		</>
	);
}
