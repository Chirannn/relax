import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { SocialPage } from '../pages/SocialPage';
import { useAuthStore } from '../store/useAuthStore';

describe('RELAX Phase 14 Social & RELAX Together UI', () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'guest', user: null });
  });

  it('shows Guest Mode explanation without forcing login on /social', () => {
    render(
      <MemoryRouter>
        <SocialPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Social & RELAX Together' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign In to Connect' })).toBeInTheDocument();
  });

  it('renders Friends, RELAX Together, and Notifications tabs when authenticated', () => {
    useAuthStore.setState({
      status: 'authenticated',
      user: {
        userId: 'usr-1',
        email: 'a@relax.local',
        isVerified: true,
        displayName: 'Monochrome Listener',
        visibility: 'private',
      },
    });
    render(
      <MemoryRouter>
        <SocialPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Friends & RELAX Together' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Friends/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /RELAX Together/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Notifications/i })).toBeInTheDocument();
  });
});
