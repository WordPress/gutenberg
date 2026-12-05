import type { ComponentType } from '@wordpress/element';
import type { DataFormControlProps } from '@wordpress/dataviews';
import { privateApis as mediaUtilsPrivateApis } from '@wordpress/media-utils';
import { unlock } from '../lock-unlock';
import type { SiteSettings } from './types';

const { MediaEdit } = unlock( mediaUtilsPrivateApis );

export default MediaEdit as ComponentType<
	DataFormControlProps< SiteSettings >
>;
