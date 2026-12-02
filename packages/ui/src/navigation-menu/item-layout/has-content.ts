import { Children } from '@wordpress/element';
import type { ReactNode } from 'react';

// Whether a slot renders anything. Keeps zero, which is a valid count.
export function hasContent( content: ReactNode ) {
	return Children.toArray( content ).some( ( child ) => child !== '' );
}
