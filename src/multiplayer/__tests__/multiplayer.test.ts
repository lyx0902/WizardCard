import { describe, expect, it } from 'vitest';
import {
  applyGameAction,
  BLIND_CARD_PLACEHOLDER_ID,
  createNewGame,
  DEFAULT_GAME_CONFIG,
  getClientVisibleState,
  getLegalBids,
  getLegalCards,
  resolveClientAction,
  type GameState,
  type SeatSpec,
} from '../../engine';
import {
  buildInviteUrl,
  MemoryRoomHub,
  normalizeRoomCodeInput,
  normalizeSupabaseUrl,
  OnlineRoomController,
  type OnlineRoomViewState,
} from '../index';

async function waitFor(predicate: () => boolean, timeoutMs = 4000): Promise<void> {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) {
      throw new Error(`waitFor timed out after ${timeoutMs}ms`);
    }
    await new Promise((r) => setTimeout(r, 10));
  }
}

describe('WizardCard Multiplayer Engine & Protocol', () => {
  it('supports multi-human + AI seat initialization and strict anti-cheat client masking', () => {
    const seats: SeatSpec[] = [
      { id: 'p-host', name: '房主', isHuman: true, avatarPath: 'player', accentColor: '#eab308' },
      { id: 'p-alice', name: '爱丽丝', isHuman: true, avatarPath: 'player', accentColor: '#38bdf8' },
      { id: 'p-bob', name: '鲍勃', isHuman: true, avatarPath: 'player', accentColor: '#f472b6' },
      { id: 'ai-viktor', name: '维克多', isHuman: false, personaId: 'viktor', avatarPath: './assets/avatars/viktor.jpg', accentColor: '#6366f1' },
    ];

    const state = createNewGame({
      config: {
        ...DEFAULT_GAME_CONFIG,
        playerCount: 4,
        lengthMode: 'custom',
        customRounds: [3, 4],
        biddingVisibility: 'hidden',
      },
      seats,
      seed: 20261226,
    });

    expect(state.players.map((p) => p.id)).toEqual(['p-host', 'p-alice', 'p-bob', 'ai-viktor']);
    expect(state.players.filter((p) => p.isHuman)).toHaveLength(3);

    // Ensure Alice's client view hides everyone else's cards while preserving accurate handCount
    const aliceView = getClientVisibleState(state, 'p-alice');
    for (const p of aliceView.players) {
      expect(p.handCount).toBe(3);
      if (p.id === 'p-alice') {
        expect(p.hand).toHaveLength(3);
      } else {
        expect(p.hand).toHaveLength(0);
      }
    }

    // Submit a hidden bid for host; Alice should see host in hiddenBidSubmittedIds but NOT the numeric value
    let working = state;
    if (working.phase === 'dealer_trump') {
      const dealer = working.players[working.dealerIndex];
      working = applyGameAction(working, { type: 'CHOOSE_TRUMP', playerId: dealer.id, suit: 'blue' });
    }
    const afterHostBid = applyGameAction(working, {
      type: 'SUBMIT_BID',
      playerId: 'p-host',
      bid: 2,
    });
    const aliceAfterHostBid = getClientVisibleState(afterHostBid, 'p-alice');
    expect(aliceAfterHostBid.bidsSubmitted['p-host']).toBeUndefined();
    expect(aliceAfterHostBid.hiddenBidSubmittedIds).toContain('p-host');
    expect(aliceAfterHostBid.players.find((p) => p.id === 'p-host')?.bid).toBeNull();
  });

  it('masks viewer self-card in BGA Foresight Round 1 and resolves blind placeholder play on host', () => {
    const seats: SeatSpec[] = [
      { id: 'p-host', name: '房主', isHuman: true, avatarPath: 'player', accentColor: '#eab308' },
      { id: 'p-alice', name: '爱丽丝', isHuman: true, avatarPath: 'player', accentColor: '#38bdf8' },
      { id: 'p-bob', name: '鲍勃', isHuman: true, avatarPath: 'player', accentColor: '#f472b6' },
    ];

    let state = createNewGame({
      config: {
        ...DEFAULT_GAME_CONFIG,
        playerCount: 3,
        lengthMode: 'first5',
        foresightRound1: true,
      },
      seats,
      seed: 424242,
    });

    if (state.phase === 'dealer_trump') {
      state = applyGameAction(state, {
        type: 'CHOOSE_TRUMP',
        playerId: state.players[state.dealerIndex].id,
        suit: 'red',
      });
    }

    // In Foresight Round 1, Alice sees opponents' true cards, but her own card is replaced by the opaque placeholder
    const aliceView = getClientVisibleState(state, 'p-alice');
    const aliceSelf = aliceView.players.find((p) => p.id === 'p-alice')!;
    const hostFromAlice = aliceView.players.find((p) => p.id === 'p-host')!;
    expect(aliceSelf.hand).toHaveLength(1);
    expect(aliceSelf.hand[0].id).toBe(BLIND_CARD_PLACEHOLDER_ID);
    expect(hostFromAlice.hand).toHaveLength(1);
    expect(hostFromAlice.hand[0].id).toBe(state.players[0].hand[0].id);

    // Complete bidding
    for (const pid of state.biddingOrder) {
      state = applyGameAction(state, { type: 'SUBMIT_BID', playerId: pid, bid: 0 });
    }
    expect(state.phase).toBe('playing');

    const leader = state.players[state.currentTurnIndex];
    const resolved = resolveClientAction(state, {
      type: 'PLAY_CARD',
      playerId: leader.id,
      cardId: BLIND_CARD_PLACEHOLDER_ID,
    });
    expect(resolved.type === 'PLAY_CARD' && resolved.cardId).toBe(leader.hand[0].id);
    const afterPlay = applyGameAction(state, resolved);
    expect(afterPlay.currentTrick).toHaveLength(1);
    expect(afterPlay.currentTrick[0].card.id).toBe(leader.hand[0].id);
  });

  it('normalizes room codes, Supabase URLs & invite URLs cleanly', () => {
    expect(normalizeRoomCodeInput('  wiz-k7m9p2  ')).toBe('K7M9P2');
    expect(
      normalizeRoomCodeInput('https://lyx0902.github.io/WizardCard/?room=ab3c9d&mode=supabase'),
    ).toBe('AB3C9D');
    expect(normalizeSupabaseUrl('https://demo.supabase.co/rest/v1/')).toBe(
      'https://demo.supabase.co',
    );
    expect(normalizeSupabaseUrl('https://demo.supabase.co/realtime/v1')).toBe(
      'https://demo.supabase.co',
    );
    const url = buildInviteUrl('K7M9P2', 'supabase', {
      supabaseUrl: 'https://demo.supabase.co/rest/v1',
      supabaseAnonKey: 'demo-key-1234567890',
      publicWebUrl: 'https://lyx0902.github.io/WizardCard/',
    });
    expect(url).toBe('https://lyx0902.github.io/WizardCard/?room=K7M9P2');
  });

  it('runs a full end-to-end 3-client + 1-AI online room with E2E encryption, auth checks, AI takeover & reconnect', async () => {
    const hub = new MemoryRoomHub();

    let hostView: OnlineRoomViewState | null = null;
    let hostGame: GameState | null = null;
    let aliceView: OnlineRoomViewState | null = null;
    let aliceGame: GameState | null = null;
    let bobView: OnlineRoomViewState | null = null;
    let bobGame: GameState | null = null;
    const bobRejections: string[] = [];

    const host = new OnlineRoomController(
      {
        onViewStateChange: (v) => {
          hostView = v;
        },
        onGameStateChange: (g) => {
          hostGame = g;
        },
      },
      { clientId: 'client-host', aiDelayOverrideMs: 5 },
    );

    const alice = new OnlineRoomController(
      {
        onViewStateChange: (v) => {
          aliceView = v;
        },
        onGameStateChange: (g) => {
          aliceGame = g;
        },
      },
      { clientId: 'client-alice', aiDelayOverrideMs: 5 },
    );

    const bob = new OnlineRoomController(
      {
        onViewStateChange: (v) => {
          bobView = v;
        },
        onGameStateChange: (g) => {
          bobGame = g;
        },
        onActionRejected: (r) => {
          bobRejections.push(r);
        },
      },
      { clientId: 'client-bob', aiDelayOverrideMs: 5 },
    );

    const roomCode = await host.createRoom({
      hostName: '房主小明',
      config: {
        ...DEFAULT_GAME_CONFIG,
        playerCount: 4,
        lengthMode: 'custom',
        customRounds: [1, 2],
        biddingVisibility: 'open',
      },
      selectedPersonas: ['viktor', 'camilla', 'elene'],
      transport: hub.createTransport(),
      roomCode: 'TEST42',
    });

    expect(roomCode).toBe('TEST42');

    await alice.joinRoom({
      roomCode,
      playerName: '爱丽丝',
      transport: hub.createTransport(),
      reconnectToken: 'tok-alice',
    });
    await bob.joinRoom({
      roomCode,
      playerName: '鲍勃',
      transport: hub.createTransport(),
      reconnectToken: 'tok-bob',
    });

    await waitFor(() => (hostView?.snapshot?.seats.filter((s) => s.kind === 'human').length ?? 0) === 3);

    alice.setGuestReady(true);
    bob.setGuestReady(true);
    await waitFor(() =>
      Boolean(hostView?.snapshot?.seats.filter((s) => s.kind === 'human').every((s) => s.ready)),
    );

    // Start match: empty 4th seat auto-fills with AI
    host.startOnlineMatch(987654);

    await waitFor(() => Boolean(hostGame && aliceGame && bobGame));

    const aliceId = aliceView!.localPlayerId!;
    const bobId = bobView!.localPlayerId!;
    const hostId = hostView!.localPlayerId!;

    // Verify wire-level E2E AES-GCM encryption on STATE_SYNC packets when WebCrypto is available
    const syncFrames = hub.capturedMessages.filter((m) => m.msg.type === 'STATE_SYNC');
    expect(syncFrames.length).toBeGreaterThanOrEqual(2);
    for (const frame of syncFrames) {
      if (frame.msg.type === 'STATE_SYNC') {
        expect(frame.msg.payload.encrypted).toBe(true);
      }
    }

    // Verify anti-cheat: Bob's view cannot see Host's or Alice's cards
    expect(bobGame!.players.find((p) => p.id === hostId)?.hand).toHaveLength(0);
    expect(bobGame!.players.find((p) => p.id === aliceId)?.hand).toHaveLength(0);
    expect(bobGame!.players.find((p) => p.id === bobId)?.hand).toHaveLength(1);

    // Verify strict ownership: Bob attempting to impersonate Alice must be rejected
    bob.dispatchAction({ type: 'SUBMIT_BID', playerId: aliceId, bid: 0 });
    await waitFor(() => bobRejections.length > 0);

    // Test Quick Chat propagation
    alice.sendQuickChat('这把稳了！');
    await waitFor(() => bobGame?.chatBubble[aliceId]?.text === '这把稳了！');

    // Helper to drive whichever human currently needs to act
    const controllers: Record<string, { ctrl: OnlineRoomController; getState: () => GameState | null }> = {
      [hostId]: { ctrl: host, getState: () => hostGame },
      [aliceId]: { ctrl: alice, getState: () => aliceGame },
      [bobId]: { ctrl: bob, getState: () => bobGame },
    };

    const driveOneHumanStep = (): boolean => {
      const auth = host.getAuthoritativeState();
      if (!auth) return false;

      if (auth.phase === 'dealer_trump') {
        const dealer = auth.players[auth.dealerIndex];
        const entry = controllers[dealer.id];
        if (entry) {
          entry.ctrl.dispatchAction({ type: 'CHOOSE_TRUMP', playerId: dealer.id, suit: 'blue' });
          return true;
        }
      }
      if (auth.phase === 'bidding') {
        const bidderId = auth.biddingOrder[auth.currentBidderIndex];
        const entry = controllers[bidderId];
        if (entry && entry.getState()) {
          const legal = getLegalBids(entry.getState()!, bidderId);
          entry.ctrl.dispatchAction({ type: 'SUBMIT_BID', playerId: bidderId, bid: legal[0] });
          return true;
        }
      }
      if (auth.phase === 'playing') {
        const actor = auth.players[auth.currentTurnIndex];
        const entry = controllers[actor.id];
        const viewState = entry?.getState();
        if (entry && viewState) {
          const me = viewState.players.find((p) => p.id === actor.id);
          if (me && me.hand.length > 0) {
            const legal = getLegalCards(me.hand, viewState.currentTrick, viewState.config);
            if (legal.length > 0) {
              entry.ctrl.dispatchAction({
                type: 'PLAY_CARD',
                playerId: actor.id,
                cardId: legal[0].id,
              });
              return true;
            }
          }
        }
      }
      return false;
    };

    // Play Round 1 until round_summary
    const deadlineR1 = Date.now() + 4000;
    while (host.getAuthoritativeState()?.phase !== 'round_summary') {
      if (Date.now() > deadlineR1) throw new Error('Round 1 did not finish in time');
      driveOneHumanStep();
      await new Promise((r) => setTimeout(r, 15));
    }

    // All 3 humans mark round ready -> advances to Round 2
    host.markRoundReady();
    alice.markRoundReady();
    bob.markRoundReady();
    await waitFor(() => host.getAuthoritativeState()?.roundIndex === 1);

    // Simulate Alice dropping connection in Round 2 -> Host enables AI takeover -> Alice reconnects
    await alice.leaveRoom(false);
    await waitFor(
      () => host.getViewState().snapshot?.seats.find((s) => s.playerId === aliceId)?.connected === false,
    );

    host.toggleAiTakeover(aliceId);
    expect(host.getViewState().snapshot?.seats.find((s) => s.playerId === aliceId)?.aiTakeover).toBe(true);

    // Reconnect Alice with a brand new clientId but same reconnectToken
    let aliceReconnectedGame: GameState | null = null;
    let aliceReconnectedView: OnlineRoomViewState | null = null;
    const aliceReborn = new OnlineRoomController(
      {
        onViewStateChange: (v) => {
          aliceReconnectedView = v;
        },
        onGameStateChange: (g) => {
          aliceReconnectedGame = g;
        },
      },
      { clientId: 'client-alice-reborn', aiDelayOverrideMs: 5 },
    );

    await aliceReborn.joinRoom({
      roomCode,
      playerName: '爱丽丝',
      transport: hub.createTransport(),
      reconnectToken: 'tok-alice',
    });

    await waitFor(() => Boolean(aliceReconnectedGame));
    expect(aliceReconnectedView!.localPlayerId).toBe(aliceId);
    expect(host.getViewState().snapshot?.seats.find((s) => s.playerId === aliceId)?.aiTakeover).toBe(false);
    expect(host.getViewState().snapshot?.seats.find((s) => s.playerId === aliceId)?.connected).toBe(true);

    // Swap reconnected Alice into controllers and finish Round 2 -> game_over
    controllers[aliceId] = {
      ctrl: aliceReborn,
      getState: () => aliceReconnectedGame,
    };

    const deadlineR2 = Date.now() + 5000;
    while (host.getAuthoritativeState()?.phase !== 'round_summary') {
      if (Date.now() > deadlineR2) throw new Error('Round 2 did not finish in time');
      driveOneHumanStep();
      await new Promise((r) => setTimeout(r, 15));
    }

    host.markRoundReady(true);
    await waitFor(() => host.getAuthoritativeState()?.phase === 'game_over');
    await waitFor(() => bobGame?.phase === 'game_over' && aliceReconnectedGame?.phase === 'game_over');

    // Return everyone cleanly to waiting room
    host.returnToWaitingRoom();
    await waitFor(() => bobView?.snapshot?.status === 'waiting' && bobGame === null);

    await Promise.all([host.leaveRoom(), bob.leaveRoom(false), aliceReborn.leaveRoom(false)]);
  });
});
