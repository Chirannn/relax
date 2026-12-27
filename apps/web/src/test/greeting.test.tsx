import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import {
  HomePage,
  extractFirstName,
  formatPersonalizedGreeting,
  getGreeting,
} from '../pages/HomePage';
import { useAuthStore } from '../store/useAuthStore';

describe('Personalized Opening Greeting', () => {
  afterEach(() => {
    useAuthStore.setState({ status: 'guest', user: null });
  });

  it('computes device-local time greetings across all periods', () => {
    expect(getGreeting(new Date(2026, 0, 1, 9, 15))).toBe('Good morning');
    expect(getGreeting(new Date(2026, 0, 1, 14, 30))).toBe('Good afternoon');
    expect(getGreeting(new Date(2026, 0, 1, 20, 45))).toBe('Good evening');
  });

  it('extracts first name safely and rejects emails, internal IDs, and nullish strings', () => {
    expect(extractFirstName('Alex Morgan')).toBe('Alex');
    expect(extractFirstName('  Priya   Narayanan  ')).toBe('Priya');
    expect(extractFirstName('user@example.com')).toBeNull();
    expect(extractFirstName('usr_12345')).toBeNull();
    expect(extractFirstName('guest_999')).toBeNull();
    expect(extractFirstName('null')).toBeNull();
    expect(extractFirstName('undefined')).toBeNull();
    expect(extractFirstName('Guest')).toBeNull();
    expect(extractFirstName('')).toBeNull();
  });

  it('formats greeting for authenticated users and keeps generic greeting for guests', () => {
    const morning = new Date(2026, 0, 1, 8, 0);
    expect(formatPersonalizedGreeting('authenticated', 'Arjun Kumar', morning)).toBe('Good morning, Arjun');
    expect(formatPersonalizedGreeting('guest', 'Arjun Kumar', morning)).toBe('Good morning');
    expect(formatPersonalizedGreeting('authenticated', 'arjun@example.com', morning)).toBe('Good morning');
  });

  it('updates HomePage greeting reactively across sign-in, displayName change, account switch, and logout', () => {
    useAuthStore.setState({ status: 'guest', user: null });

    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );

    const expectedBase = getGreeting();
    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading.textContent).toBe(expectedBase);
    expect(heading.className).toContain('break-words');

    act(() => {
      useAuthStore.setState({
        status: 'authenticated',
        user: {
          userId: 'usr_g1',
          email: 'meera@example.com',
          isVerified: true,
          displayName: 'Meera Krishnan',
          visibility: 'private',
          authProvider: 'google',
        },
      });
    });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(`${expectedBase}, Meera`);

    act(() => {
      useAuthStore.setState({
        status: 'authenticated',
        user: {
          userId: 'usr_g1',
          email: 'meera@example.com',
          isVerified: true,
          displayName: 'Kavya Krishnan',
          visibility: 'private',
          authProvider: 'google',
        },
      });
    });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(`${expectedBase}, Kavya`);

    act(() => {
      useAuthStore.setState({ status: 'guest', user: null });
    });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(expectedBase);
  });
});
