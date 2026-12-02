/**
 * @license
 * Copyright 2026 AionUi (aionui.com)
 * SPDX-License-Identifier: Apache-2.0
 */
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  desktop: false,
  getStatus: vi.fn(),
  statusChanged: vi.fn((_listener: (status: { running: boolean }) => void) => () => {}),
  navigate: vi.fn(),
  setFontSize: vi.fn(),
  getPluginStatus: vi.fn(),
  pluginStatusChanged: vi.fn(() => () => {}),
}));
vi.mock('@/renderer/utils/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/renderer/utils/platform')>()),
  isElectronDesktop: () => mocks.desktop,
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }) }));
vi.mock('react-router-dom', () => ({ useNavigate: () => mocks.navigate }));
vi.mock('@/common/adapter/ipcBridge', () => ({
  webui: { getStatus: { invoke: mocks.getStatus }, statusChanged: { on: mocks.statusChanged } },
  shell: {},
  channel: {
    getPluginStatus: { invoke: mocks.getPluginStatus },
    pluginStatusChanged: { on: mocks.pluginStatusChanged },
  },
}));
vi.mock('@/common/config/configService', () => ({ configService: { get: vi.fn() } }));
vi.mock('@/renderer/hooks/assistant/useTalkToButler', () => ({ useTalkToButler: () => vi.fn() }));
vi.mock('@/renderer/components/settings/SettingsModal/settingsViewContext', () => ({
  useSettingsViewMode: () => 'page',
}));
vi.mock('@/renderer/components/base/AionScrollArea', () => ({
  default: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
}));
vi.mock('@/renderer/hooks/agent/useModelProviderList', () => ({ useModelProviderList: () => ({ providers: [] }) }));
vi.mock('@/renderer/pages/conversation/platforms/gemini/useGoogleModelSelection', () => ({
  useGoogleModelSelection: () => ({}),
}));
vi.mock('@/renderer/components/settings/SettingsModal/contents/channels/TelegramConfigForm', () => ({
  default: () => null,
}));
vi.mock('@/renderer/components/settings/SettingsModal/contents/channels/SlackConfigForm', () => ({
  default: () => null,
}));
vi.mock('@/renderer/components/settings/SettingsModal/contents/channels/DiscordConfigForm', () => ({
  default: () => null,
}));
vi.mock('@/renderer/components/settings/SettingsModal/contents/channels/LarkConfigForm', () => ({
  default: () => null,
}));
vi.mock('@/renderer/components/settings/SettingsModal/contents/channels/DingTalkConfigForm', () => ({
  default: () => null,
}));
vi.mock('@/renderer/components/settings/SettingsModal/contents/channels/WeixinConfigForm', () => ({
  default: () => null,
}));
vi.mock('@/renderer/components/settings/SettingsModal/contents/channels/WecomConfigForm', () => ({
  default: () => null,
}));
vi.mock('@/renderer/pages/settings/AppearanceSettings/CssThemeSettings', () => ({ default: () => null }));
vi.mock('@/renderer/components/settings/ScaleControl', () => ({ default: () => <div>desktop scale</div> }));
vi.mock('@/renderer/components/settings/SettingsModal/contents/AppearanceModalContent/FontFamilySelect', () => ({
  default: () => null,
}));
vi.mock('@/renderer/components/settings/SettingsModal/contents/AppearanceModalContent/FontWeightSelect', () => ({
  default: () => null,
}));
vi.mock('@/renderer/hooks/context/ThemeContext', () => ({
  useThemeContext: () => ({
    fontSizes: { app: 14, chat: 14, markdown: 14, code: 14 },
    fontFamilies: {},
    fontWeights: {},
    setFontSize: mocks.setFontSize,
  }),
}));

import QuickActionButtons from '@/renderer/pages/guid/components/QuickActionButtons';
import WebuiModalContent from '@/renderer/components/settings/SettingsModal/contents/WebuiModalContent';
import AppearanceModalContent from '@/renderer/components/settings/SettingsModal/contents/AppearanceModalContent';
import ChannelModalContent from '@/renderer/components/settings/SettingsModal/contents/channels/ChannelModalContent';

const renderActions = () =>
  render(<QuickActionButtons onOpenLink={vi.fn()} onOpenBugReport={vi.fn()} inactiveBorderColor='' activeShadow='' />);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.desktop = false;
  mocks.getStatus.mockResolvedValue({
    running: true,
    port: 25808,
    adminUsername: 'admin',
    localUrl: 'http://localhost:3000',
    networkUrl: 'http://192.0.2.1:3000',
  });
  mocks.getPluginStatus.mockResolvedValue([
    {
      type: 'ext-wecom-bot',
      status: 'stopped',
      enabled: false,
      extensionMeta: {
        name: 'Callback test channel',
        configFields: [
          { key: 'publicBaseUrl', label: 'Public base URL', type: 'text', default: 'https://public.example/' },
        ],
      },
    },
  ]);
});
afterEach(cleanup);

describe('desktop server controls', () => {
  it('omits the unresolvable server status action in WebUI', () => {
    renderActions();
    expect(screen.queryByText(/settings.webui/)).toBeNull();
    expect(mocks.getStatus).not.toHaveBeenCalled();
    expect(mocks.statusChanged).not.toHaveBeenCalled();
  });

  it('keeps desktop status updates and settings navigation', async () => {
    mocks.desktop = true;
    renderActions();
    await waitFor(() => expect(screen.getByText(/settings.webui.running/)).toBeTruthy());
    fireEvent.click(screen.getByText(/settings.webui.running/));
    expect(mocks.navigate).toHaveBeenCalledWith('/settings/webui');
    const listener = mocks.statusChanged.mock.calls[0]?.[0] as unknown as (status: { running: boolean }) => void;
    act(() => listener({ running: false }));
    expect(screen.getByText(/settings.webui.enable/)).toBeTruthy();
  });

  it('renders browser channel settings without starting desktop lifecycle effects', async () => {
    render(<WebuiModalContent />);
    await screen.findByText('settings.channels.title');
    expect(mocks.getStatus).not.toHaveBeenCalled();
    await screen.findByText(/http:\/\/localhost:25808\/ext-wecom-bot\/webhook/);
    expect(screen.getByText(/https:\/\/public.example\/ext-wecom-bot\/webhook/)).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText('Public base URL'), { target: { value: 'https://changed.example/' } });
    expect(screen.getByText(/https:\/\/changed.example\/ext-wecom-bot\/webhook/)).toBeTruthy();
    expect(mocks.getPluginStatus).toHaveBeenCalledOnce();
    expect(mocks.pluginStatusChanged).toHaveBeenCalledOnce();
    expect(mocks.getStatus).not.toHaveBeenCalled();
    expect(mocks.statusChanged).not.toHaveBeenCalled();
  });

  it('keeps desktop channel callback URLs from server status', async () => {
    mocks.desktop = true;
    render(<ChannelModalContent />);
    await screen.findByText(/http:\/\/localhost:3000\/ext-wecom-bot\/webhook/);
    expect(screen.getByText(/http:\/\/192.0.2.1:3000\/ext-wecom-bot\/webhook/)).toBeTruthy();
    expect(mocks.getStatus).toHaveBeenCalledOnce();
  });

  it('still loads and subscribes to server status on desktop', async () => {
    mocks.desktop = true;
    render(<WebuiModalContent />);
    await waitFor(() => expect(mocks.getStatus).toHaveBeenCalledOnce());
    expect(mocks.statusChanged).toHaveBeenCalledOnce();
  });
});

describe('appearance controls', () => {
  it('hides unsupported browser zoom while keeping font size editing usable', () => {
    render(<AppearanceModalContent />);
    expect(screen.queryByText('settings.scale')).toBeNull();
    fireEvent.click(screen.getAllByLabelText('settings.fontSizeIncrease')[0]);
    expect(mocks.setFontSize).toHaveBeenCalledWith('app', 15);
  });

  it('keeps window scale control on desktop', () => {
    mocks.desktop = true;
    render(<AppearanceModalContent />);
    expect(screen.getByText('desktop scale')).toBeTruthy();
  });
});
