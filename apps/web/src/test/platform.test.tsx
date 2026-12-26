import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { SettingsPage } from '../pages/SettingsPage';
import { usePlatformStore } from '../store/usePlatformStore';

describe('RELAX Phase 18 Platform Integration', () => {
  it('validates deep links and saves crash recovery checkpoints in usePlatformStore', () => {
    const store = usePlatformStore.getState();
    const valid = store.validateDeepLink('relax://album/alb_42');
    expect(valid?.kind).toBe('album');
    expect(valid?.id).toBe('alb_42');

    const rejected = store.validateDeepLink('relax://track/t1?access_token=leak');
    expect(rejected).toBeNull();

    store.saveRecoveryCheckpoint();
    expect(usePlatformStore.getState().recoverySnapshot).not.toBeNull();
  });

  it('renders Platform & Native settings tab in SettingsPage', () => {
    render(
      <MemoryRouter>
        <SettingsPage />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Developer & Diagnostics' }));
    expect(screen.getByText(/Backend API/i)).toBeInTheDocument();
  });
});
