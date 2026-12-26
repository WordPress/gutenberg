import { AwarenessState } from './awareness-state';
import { getCollaboratorInfo } from './provider';
import { areCollaboratorInfosEqual } from './utils';
import type { BaseState } from './types';

export abstract class BaseAwarenessState<
	State extends BaseState,
> extends AwarenessState< State > {
	protected onSetUp(): void {
		void getCollaboratorInfo( this.clientID, ( info ) => {
			this.setLocalStateField( 'collaboratorInfo', info );
		} );
	}
}

export const baseEqualityFieldChecks = {
	collaboratorInfo: areCollaboratorInfosEqual,
};

export class BaseAwareness extends BaseAwarenessState< BaseState > {
	protected equalityFieldChecks = baseEqualityFieldChecks;
}
