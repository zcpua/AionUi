/**
 * @license
 * Copyright 2025 AionUi (aionui.com)
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Reconcile wiring: `reconcileGeneratingFromRuntime` lets an authoritative
 * runtime summary (hydrate / send-accepted) relight the sidebar spinner when a
 * WS stream frame was missed (window reload/reconnect race). It must only
 * ever turn the flag ON — clearing stays exclusively with terminal stream
 * frames / turn.completed.
 */

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ipcBridge } from '@/common';
import { logStreamTerminalObserved } from '@/renderer/pages/conversation/runtime/useConversationRuntimeView';

vi.mock('@/common', () => ({
  ipcBridge: {
    database: {
      getUserConversations: { invoke: vi.fn(() => new Promise(() => {})) },
    },
    conversation: {
      listChanged: { on: () => () => {} },
      responseStream: { on: () => () => {} },
      turnCompleted: { on: () => () => {} },
      confirmation: { remove: { on: () => () => {} } },
    },
    application: {
      writeRendererLog: { invoke: vi.fn().mockResolvedValue(undefined) },
    },
  },
}));

vi.mock('@/renderer/utils/emitter', () => ({ addEventListener: () => () => {} }));

import {
  reconcileGeneratingFromRuntime,
  useConversationListSync,
} from '@/renderer/pages/conversation/GroupedHistory/hooks/useConversationListSync';

describe('reconcileGeneratingFromRuntime', () => {
  it('updates browser generation state without sending desktop log requests', () => {
    Reflect.deleteProperty(window, 'electronAPI');
    vi.mocked(ipcBridge.application.writeRendererLog.invoke).mockClear();
    const { result } = renderHook(() => useConversationListSync());
    act(() => reconcileGeneratingFromRuntime('conv-browser-log', true));
    expect(result.current.isConversationGenerating('conv-browser-log')).toBe(true);
    expect(ipcBridge.application.writeRendererLog.invoke).not.toHaveBeenCalled();
  });

  it('skips desktop terminal log requests in WebUI', () => {
    vi.mocked(ipcBridge.application.writeRendererLog.invoke).mockClear();
    logStreamTerminalObserved('conv-browser-log', 'turn-1', 'acp', 'finish');
    expect(ipcBridge.application.writeRendererLog.invoke).not.toHaveBeenCalled();
  });

  it('retains desktop terminal logging', () => {
    Object.defineProperty(window, 'electronAPI', { configurable: true, value: {} });
    vi.mocked(ipcBridge.application.writeRendererLog.invoke).mockClear();
    try {
      logStreamTerminalObserved('conv-desktop-log', 'turn-1', 'acp', 'finish');
      expect(ipcBridge.application.writeRendererLog.invoke).toHaveBeenCalledOnce();
    } finally {
      Reflect.deleteProperty(window, 'electronAPI');
    }
  });
  // Each test uses a distinct conversation id (conv-a/b/c/d) since the store
  // backing this hook is module-level and persists across tests in this file.

  it('marks a conversation generating when isProcessing is true', () => {
    const { result } = renderHook(() => useConversationListSync());

    act(() => {
      reconcileGeneratingFromRuntime('conv-a', true);
    });

    expect(result.current.isConversationGenerating('conv-a')).toBe(true);
  });

  it('does not touch other conversations when reconciling one id', () => {
    const { result } = renderHook(() => useConversationListSync());

    act(() => {
      reconcileGeneratingFromRuntime('conv-b', true);
    });

    expect(result.current.isConversationGenerating('conv-b')).toBe(true);
    expect(result.current.isConversationGenerating('conv-c')).toBe(false);
  });

  it('leaves the generating state unchanged when isProcessing is false', () => {
    const { result } = renderHook(() => useConversationListSync());

    act(() => {
      reconcileGeneratingFromRuntime('conv-d', false);
    });

    expect(result.current.isConversationGenerating('conv-d')).toBe(false);
  });
});
