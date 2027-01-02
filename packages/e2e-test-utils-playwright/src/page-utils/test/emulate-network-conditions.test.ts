import { describe, expect, it, vi } from 'vitest';
import type { PageUtils } from '../';
import { emulateNetworkConditions } from '../emulate-network-conditions';

function createPageUtils( {
	browserName = 'chromium',
	session = {
		send: vi.fn().mockResolvedValue( undefined ),
		detach: vi.fn().mockResolvedValue( undefined ),
	},
}: {
	browserName?: string;
	session?: {
		send: ReturnType< typeof vi.fn >;
		detach: ReturnType< typeof vi.fn >;
	};
} = {} ) {
	const newCDPSession = vi.fn().mockResolvedValue( session );
	const page = {
		context: () => ( { newCDPSession } ),
	};
	const pageUtils = {
		browserName,
		page,
	} as unknown as PageUtils;

	return { newCDPSession, page, pageUtils, session };
}

describe( 'emulateNetworkConditions', () => {
	it( 'sends the condition object unchanged and detaches once on success', async () => {
		const condition = {
			offline: false,
			latency: 100,
			downloadThroughput: 1000,
			uploadThroughput: 500,
		};
		const { newCDPSession, page, pageUtils, session } = createPageUtils();

		await emulateNetworkConditions.call( pageUtils, condition );

		expect( newCDPSession ).toHaveBeenCalledTimes( 1 );
		expect( newCDPSession ).toHaveBeenCalledWith( page );
		expect( session.send ).toHaveBeenCalledTimes( 1 );
		expect( session.send ).toHaveBeenCalledWith(
			'Network.emulateNetworkConditions',
			condition
		);
		expect( session.send.mock.calls[ 0 ][ 1 ] ).toBe( condition );
		expect( session.detach ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'maps predefined condition names to their network conditions', async () => {
		const { pageUtils, session } = createPageUtils();

		await emulateNetworkConditions.call( pageUtils, 'Slow 3G' );

		expect( session.send ).toHaveBeenCalledWith(
			'Network.emulateNetworkConditions',
			{
				offline: false,
				downloadThroughput: 50000,
				uploadThroughput: 50000,
				latency: 2000,
			}
		);
		expect( session.detach ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'attempts to detach when the command rejects and rethrows the original error', async () => {
		const commandError = new Error( 'emulation failed' );
		const session = {
			send: vi.fn().mockRejectedValue( commandError ),
			detach: vi.fn().mockResolvedValue( undefined ),
		};
		const { pageUtils } = createPageUtils( { session } );

		await expect(
			emulateNetworkConditions.call( pageUtils, {
				offline: false,
				latency: 0,
				downloadThroughput: -1,
				uploadThroughput: -1,
			} )
		).rejects.toBe( commandError );

		expect( session.detach ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'preserves the original command error when detach also rejects', async () => {
		const commandError = new Error( 'emulation failed' );
		const detachError = new Error( 'detach failed' );
		const session = {
			send: vi.fn().mockRejectedValue( commandError ),
			detach: vi.fn().mockRejectedValue( detachError ),
		};
		const { pageUtils } = createPageUtils( { session } );

		await expect(
			emulateNetworkConditions.call( pageUtils, {
				offline: false,
				latency: 0,
				downloadThroughput: -1,
				uploadThroughput: -1,
			} )
		).rejects.toBe( commandError );

		expect( session.detach ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'keeps the non-Chromium guard without creating a session', async () => {
		const { newCDPSession, pageUtils, session } = createPageUtils( {
			browserName: 'firefox',
		} );

		await expect(
			emulateNetworkConditions.call( pageUtils, {
				offline: true,
				latency: 0,
				downloadThroughput: -1,
				uploadThroughput: -1,
			} )
		).rejects.toThrow(
			'CDP sessions are only supported on Chromium-based browsers'
		);

		expect( newCDPSession ).not.toHaveBeenCalled();
		expect( session.send ).not.toHaveBeenCalled();
		expect( session.detach ).not.toHaveBeenCalled();
	} );

	it( 'propagates session creation failure without sending or detaching', async () => {
		const creationError = new Error( 'session creation failed' );
		const { newCDPSession, pageUtils, session } = createPageUtils();
		newCDPSession.mockRejectedValue( creationError );

		await expect(
			emulateNetworkConditions.call( pageUtils, {
				offline: false,
				latency: 0,
				downloadThroughput: -1,
				uploadThroughput: -1,
			} )
		).rejects.toBe( creationError );

		expect( session.send ).not.toHaveBeenCalled();
		expect( session.detach ).not.toHaveBeenCalled();
	} );

	it( 'propagates detach failure after a successful command', async () => {
		const detachError = new Error( 'detach failed' );
		const session = {
			send: vi.fn().mockResolvedValue( undefined ),
			detach: vi.fn().mockRejectedValue( detachError ),
		};
		const { pageUtils } = createPageUtils( { session } );

		await expect(
			emulateNetworkConditions.call( pageUtils, {
				offline: false,
				latency: 0,
				downloadThroughput: -1,
				uploadThroughput: -1,
			} )
		).rejects.toBe( detachError );

		expect( session.detach ).toHaveBeenCalledTimes( 1 );
	} );
} );
