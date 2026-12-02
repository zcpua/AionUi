/**
 * @license
 * Copyright 2026 AionUi (aionui.com)
 * SPDX-License-Identifier: Apache-2.0
 */
import React from 'react';
import { act, cleanup, render, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AutoUpdateStatus } from '@/common/update/updateTypes';

const mocks = vi.hoisted(() => ({
  desktop: false,
  getZoom: vi.fn(),
  setZoom: vi.fn(),
  restore: vi.fn(),
  failure: vi.fn(),
  requestTheme: vi.fn(),
  themeChanged: vi.fn((_listener: (theme: { css?: string }) => void) => () => {}),
  autoStatus: vi.fn((_listener: (event: AutoUpdateStatus) => void) => () => {}),
  check: vi.fn().mockResolvedValue({ success: false }),
}));
vi.mock('@/renderer/utils/platform', () => ({ isElectronDesktop: () => mocks.desktop }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }) }));
vi.mock('@/renderer/hooks/context/LayoutContext', () => ({ useLayoutContext: () => ({ isMobile: false }) }));
vi.mock('@/renderer/components/settings/checkForUpdatesShared', () => ({
  getIncludePrerelease: () => false,
  runUpdateCheck: vi.fn(),
}));
vi.mock('@/renderer/components/settings/UpdateMigrationDialog', () => ({ OPEN_MIGRATION_DIALOG_EVENT: 'migration' }));
vi.mock('@/common', () => ({
  ipcBridge: {
    application: { getZoomFactor: { invoke: mocks.getZoom }, setZoomFactor: { invoke: mocks.setZoom } },
    autoUpdate: { restoreDownloaded: { invoke: mocks.restore }, status: { on: mocks.autoStatus } },
    update: {
      consumeInstallerLastFailure: { invoke: mocks.failure },
      check: { invoke: mocks.check },
      open: { on: () => () => {} },
      downloadProgress: { on: () => () => {} },
    },
    theme: { requestCurrent: { invoke: mocks.requestTheme }, changed: { on: mocks.themeChanged } },
  },
}));

import useFontScale, { FONT_SCALE_DEFAULT } from '@/renderer/hooks/ui/font/useFontScale';
import { useUpdateNotificationController } from '@/renderer/components/settings/useUpdateNotificationController';
import ShadowView from '@/renderer/components/Markdown/ShadowView';

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('__APP_VERSION__', '2.2.2');
  mocks.desktop = false;
  mocks.getZoom.mockResolvedValue(1.1);
  mocks.setZoom.mockResolvedValue(1.2);
  mocks.restore.mockResolvedValue({ success: true, data: { ready: false } });
  mocks.failure.mockResolvedValue({ success: true, data: null });
  mocks.requestTheme.mockResolvedValue({ css: '.desktop { color: red; }' });
});
afterEach(() => {
  cleanup();
  document.getElementById('theme-decoration')?.remove();
  vi.unstubAllGlobals();
});

describe('window zoom hook', () => {
  it('does not issue either unsupported zoom request in WebUI', async () => {
    const { result } = renderHook(useFontScale);
    await act(async () => {
      await result.current[1](1.2);
    });
    expect(mocks.getZoom).not.toHaveBeenCalled();
    expect(mocks.setZoom).not.toHaveBeenCalled();
    expect(result.current[0]).toBe(FONT_SCALE_DEFAULT);
  });

  it('continues to load and persist desktop zoom', async () => {
    mocks.desktop = true;
    const { result } = renderHook(useFontScale);
    await waitFor(() => expect(result.current[0]).toBe(1.1));
    await act(async () => {
      await result.current[1](1.2);
    });
    expect(mocks.setZoom).toHaveBeenCalledWith({ factor: 1.2 });
    expect(result.current[0]).toBe(1.2);
  });
});

describe('update startup effects', () => {
  it('does not wait on unsupported installer/restore requests in WebUI', () => {
    renderHook(useUpdateNotificationController);
    expect(mocks.restore).not.toHaveBeenCalled();
    expect(mocks.failure).not.toHaveBeenCalled();
  });

  it('does not hold an available update behind a browser restore that cannot complete', async () => {
    mocks.restore.mockImplementation(() => new Promise(() => {}));
    const { result } = renderHook(useUpdateNotificationController);
    await act(async () => {
      mocks.autoStatus.mock.calls[0][0]({ status: 'available', version: '2.3.0' });
    });
    expect(result.current.state.status).toBe('available');
  });

  it('restores an already downloaded desktop update', async () => {
    mocks.desktop = true;
    mocks.restore.mockResolvedValue({ success: true, data: { ready: true, version: '2.3.0' } });
    const { result } = renderHook(useUpdateNotificationController);
    await waitFor(() => expect(result.current.state.status).toBe('downloaded'));
    expect(mocks.failure).toHaveBeenCalledOnce();
  });
});

const shadowStyles = (container: HTMLElement) =>
  container.querySelector('.markdown-shadow')?.shadowRoot?.querySelector('style')?.textContent ?? '';

describe('Markdown theme compatibility', () => {
  it('uses existing browser theme CSS without requesting an Electron theme', () => {
    const style = document.createElement('style');
    style.id = 'theme-decoration';
    style.textContent = '.browser { color: red !important; }';
    document.head.appendChild(style);
    const { container } = render(<ShadowView>Markdown</ShadowView>);
    expect(mocks.requestTheme).not.toHaveBeenCalled();
    expect(shadowStyles(container)).toContain(style.textContent);
  });

  it('tracks browser custom CSS creation, changes and removal', async () => {
    const { container } = render(<ShadowView>Markdown</ShadowView>);
    const style = document.createElement('style');
    style.id = 'theme-decoration';
    style.textContent = '.first { color: red; }';
    document.head.appendChild(style);
    await waitFor(() => expect(shadowStyles(container)).toContain('.first'));
    style.textContent = '.second { color: blue; }';
    await waitFor(() => expect(shadowStyles(container)).toContain('.second'));
    style.remove();
    await waitFor(() => expect(shadowStyles(container)).not.toContain('.second'));
  });

  it('keeps desktop theme request and broadcast updates', async () => {
    mocks.desktop = true;
    const { container } = render(<ShadowView>Markdown</ShadowView>);
    await waitFor(() => expect(shadowStyles(container)).toContain('.desktop'));
    act(() => mocks.themeChanged.mock.calls[0][0]({ css: '.updated { color: blue; }' }));
    expect(shadowStyles(container)).toContain('.updated');
    expect(mocks.requestTheme).toHaveBeenCalledOnce();
  });
});
