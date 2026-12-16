import { forwardRef } from '@wordpress/element';
import type { ForwardedRef } from 'react';
import type { TagNameProps } from './types';

function TagName(
	props: TagNameProps,
	ref: ForwardedRef< HTMLOListElement & HTMLUListElement >
) {
	const { ordered, ...extraProps } = props;
	const Tag = ordered ? 'ol' : 'ul';

	return <Tag ref={ ref } { ...extraProps } />;
}

export default forwardRef( TagName );
