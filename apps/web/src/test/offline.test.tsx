import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DownloadsPage } from '../pages/DownloadsPage';
import { useOfflineStore } from '../store/useOfflineStore';

describe('RELAX Phase 16 Offline & Downloads UI', () => {
  beforeEach(() => {
    localStorage.clear();
    useOfflineStore.getState().setOfflineMode(false);
  });

  it('renders DownloadsPage and toggles Application Offline Mode', () => {
    render(
      <MemoryRouter>
        <DownloadsPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Downloads & Offline Mode' })).toBeInTheDocument();
    const toggle = screen.getByRole('switch', { name: /Offline Mode/i });
    fireEvent.click(toggle);
    expect(useOfflineStore.getState().settings.offlineMode).toBe(true);
    expect(screen.getByText(/Application Offline Mode is active/i)).toBeInTheDocument();
  });
});
