import { Notice } from '@wordpress/ui';

export function ErrorNotice( { message }: { message: string } ) {
	return (
		<Notice.Root intent="error">
			<Notice.Description>{ message }</Notice.Description>
		</Notice.Root>
	);
}
