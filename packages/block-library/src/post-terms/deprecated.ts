import type { BlockDeprecation, BlockSupports } from '@wordpress/blocks';
import migrateTextAlign from '../utils/migrate-text-align';
import type { PostTermsAttributes } from './types';

const v1: BlockDeprecation< PostTermsAttributes > = {
	attributes: {
		textAlign: {
			type: 'string',
		},
		term: {
			type: 'string',
		},
		separator: {
			type: 'string',
			default: ', ',
		},
		prefix: {
			type: 'string',
			default: '',
			role: 'content',
		},
		suffix: {
			type: 'string',
			default: '',
			role: 'content',
		},
	},
	supports: {
		anchor: true,
		html: false,
		color: {
			gradients: true,
			link: true,
			__experimentalDefaultControls: {
				background: true,
				text: true,
				link: true,
			},
		},
		spacing: {
			margin: true,
			padding: true,
		},
		typography: {
			fontSize: true,
			lineHeight: true,
			__experimentalFontFamily: true,
			__experimentalFontWeight: true,
			__experimentalFontStyle: true,
			__experimentalTextTransform: true,
			__experimentalTextDecoration: true,
			__experimentalLetterSpacing: true,
			__experimentalDefaultControls: {
				fontSize: true,
			},
		},
		interactivity: {
			clientNavigation: true,
		},
		__experimentalBorder: {
			radius: true,
			color: true,
			width: true,
			style: true,
			__experimentalDefaultControls: {
				radius: true,
				color: true,
				width: true,
				style: true,
			},
		},
	} as BlockSupports,
	migrate: migrateTextAlign,
	isEligible( attributes: PostTermsAttributes ) {
		return (
			!! attributes.textAlign ||
			!! attributes.className?.match(
				/\bhas-text-align-(left|center|right)\b/
			)
		);
	},
	save: () => null,
};

export default [ v1 ];
