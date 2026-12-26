import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { App } from '../App';
import { useAuthStore } from '../store/useAuthStore';

describe('RELAX Phase 10 Authentication & Guest Mode', () => {
  beforeEach(() => {
    useAuthStore.setState({
      status: 'guest',
      user: null,
      privacy: null,
      sessions: [],
      devices: [],
      error: null,
      busy: false,
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (url: string) => {
        if (String(url).includes('/users/me')) {
          return { ok: false, status: 401, json: async () => ({ detail: 'Not authenticated' }) };
        }
        return { ok: true, json: async () => ({ status: 'ok', database: 'sqlite', version: '0.1.0' }) };
      }),
    );
  });

  it('renders Sign In, Create Account, and Guest Local Music option on /auth', async () => {
    render(
      <MemoryRouter initialEntries={['/auth']}>
        <App />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'RELAX Account' })).toBeInTheDocument();
    expect(screen.getByLabelText('Email address')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Continue as Guest/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }));
    expect(screen.getByLabelText('Display name')).toBeInTheDocument();
    expect(screen.getByLabelText('Confirm password')).toBeInTheDocument();
  });

  it('preserves Guest Mode access to local music without forcing login', async () => {
    render(
      <MemoryRouter initialEntries={['/library/local']}>
        <App />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: /Your Library/i })).toBeInTheDocument();
  });
});
