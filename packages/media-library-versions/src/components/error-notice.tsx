import { Notice } from '@wordpress/ui';

export function ErrorNotice( { message }: { message: string } ) {
	return (
		<Notice.Root className="media-library-versions__error" intent="error">
			<Notice.Description>{ message }</Notice.Description>
		</Notice.Root>
	);
}
