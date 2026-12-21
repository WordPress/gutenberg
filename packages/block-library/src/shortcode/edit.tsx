import { __ } from '@wordpress/i18n';
import type { BlockEditProps } from '@wordpress/blocks';
import {
	PlainText,
	useBlockProps,
	privateApis as blockEditorPrivateApis,
} from '@wordpress/block-editor';
import { useInstanceId } from '@wordpress/compose';
import { shortcode } from '@wordpress/icons';
import type { ShortcodeAttributes } from './types';
import { unlock } from '../lock-unlock';

const { Placeholder } = unlock( blockEditorPrivateApis );

export default function ShortcodeEdit( {
	attributes,
	setAttributes,
}: BlockEditProps< ShortcodeAttributes > ) {
	const instanceId = useInstanceId( ShortcodeEdit );
	const inputId = `blocks-shortcode-input-${ instanceId }`;

	return (
		<div { ...useBlockProps() }>
			<Placeholder icon={ shortcode } label={ __( 'Shortcode' ) }>
				<PlainText
					className="blocks-shortcode__textarea"
					id={ inputId }
					value={ attributes.text }
					aria-label={ __( 'Shortcode text' ) }
					placeholder={ __( 'Write shortcode here…' ) }
					onChange={ ( text ) => setAttributes( { text } ) }
				/>
			</Placeholder>
		</div>
	);
}
