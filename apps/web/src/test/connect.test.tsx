import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ConnectPage } from '../pages/ConnectPage';

describe('RELAX Connect & Sync Page', () => {
  it('preserves Guest Mode and renders monochrome Connect & Sync controls', () => {
    render(
      <MemoryRouter>
        <ConnectPage />
      </MemoryRouter>,
    );

    expect(screen.getByText(/RELAX Connect & Sync/i)).toBeInTheDocument();
    expect(screen.getByText(/Guest Mode Active/i)).toBeInTheDocument();
    expect(screen.getByText(/Synchronization Preferences & Outbox/i)).toBeInTheDocument();
    expect(screen.getByText(/Synchronization Diagnostics/i)).toBeInTheDocument();
  });
});
