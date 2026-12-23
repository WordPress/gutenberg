import { __ } from '@wordpress/i18n';
import {
	InspectorControls,
	privateApis as blockEditorPrivateApis,
} from '@wordpress/block-editor';
import { unlock } from '../../lock-unlock';
import type {
	CommentsAttributes,
	CommentsInspectorControlsProps,
} from '../types';

const { HTMLElementControl } = unlock( blockEditorPrivateApis );

export default function CommentsInspectorControls( {
	attributes: { tagName },
	setAttributes,
}: CommentsInspectorControlsProps ) {
	return (
		<InspectorControls>
			<InspectorControls group="advanced">
				<HTMLElementControl
					tagName={ tagName }
					onChange={ ( value: CommentsAttributes[ 'tagName' ] ) =>
						setAttributes( { tagName: value } )
					}
					options={ [
						{ label: __( 'Default (<div>)' ), value: 'div' },
						{ label: '<section>', value: 'section' },
						{ label: '<aside>', value: 'aside' },
					] }
				/>
			</InspectorControls>
		</InspectorControls>
	);
}
