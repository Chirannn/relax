import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { App } from '../App';
import { useStartupStore } from '../store/useStartupStore';
import { useAuthStore } from '../store/useAuthStore';
import { useRecommendationStore } from '../store/useRecommendationStore';
import { streamingApiClient } from '../store/useStreamingStore';

describe('RELAX Dynamic Startup, Auth Gate & Onboarding Wizard', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    useAuthStore.setState({ status: 'guest', user: null, error: null });
    useRecommendationStore.getState().resetMusicPreferences();
    useStartupStore.setState({
      state: 'INITIALIZING',
      splashVisible: false,
      initialized: false,
      error: null,
    });
  });

  it('routes new users to AuthGateScreen and then full-screen 3-step OnboardingWizard', async () => {
    vi.spyOn(streamingApiClient, 'getMe').mockRejectedValue(new Error('No session'));
    vi.spyOn(streamingApiClient, 'getGoogleAuthStatus').mockResolvedValue({
      configured: false,
      clientId: null,
    });

    await useStartupStore.getState().runStartup({ skipSplashDelay: true });
    expect(useStartupStore.getState().state).toBe('AUTHENTICATION_REQUIRED');

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    );

    expect(screen.getByRole('button', { name: 'Continue as Guest' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Continue as Guest' }));

    await waitFor(() => {
      expect(useStartupStore.getState().state).toBe('ONBOARDING_REQUIRED');
    });

    // Step 1: Choose your music languages
    expect(screen.getByRole('heading', { name: 'Choose your music languages.' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Tamil/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    // Step 2: Who do you love listening to?
    expect(screen.getByRole('heading', { name: 'Who do you love listening to?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /A\. R\. Rahman/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /A\. R\. Rahman/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    // Step 3: What is your music taste?
    expect(screen.getByRole('heading', { name: 'What is your music taste?' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Melody$/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));

    await waitFor(() => {
      expect(useStartupStore.getState().state).toBe('READY');
    });
    expect(useRecommendationStore.getState().onboardingCompleted).toBe(true);
    expect(useRecommendationStore.getState().preferredLanguages).toEqual(['Tamil']);
  });

  it('resumes interrupted onboarding at saved step', async () => {
    localStorage.setItem('relax.guestSessionChosen.v1', 'true');
    localStorage.setItem('relax.guestProfileId.v1', 'guest_resume_1');
    localStorage.setItem('relax.activeProfileId.v1', 'guest_resume_1');
    localStorage.setItem(
      'relax.preferences.v2.guest_resume_1',
      JSON.stringify({
        preferredLanguages: ['Tamil'],
        favoriteArtists: [],
        preferredGenres: [],
        strictLanguageFiltering: true,
        onboardingCompleted: false,
        onboardingCurrentStep: 2,
      }),
    );

    vi.spyOn(streamingApiClient, 'getMe').mockRejectedValue(new Error('Offline'));
    await useStartupStore.getState().runStartup({ skipSplashDelay: true });

    expect(useStartupStore.getState().state).toBe('ONBOARDING_REQUIRED');
    expect(useRecommendationStore.getState().onboardingCurrentStep).toBe(2);
  });

  it('routes returning onboarded guest directly to READY without repeating auth or onboarding', async () => {
    localStorage.setItem('relax.guestSessionChosen.v1', 'true');
    localStorage.setItem('relax.guestProfileId.v1', 'guest_returning_1');
    localStorage.setItem('relax.activeProfileId.v1', 'guest_returning_1');
    localStorage.setItem(
      'relax.preferences.v2.guest_returning_1',
      JSON.stringify({
        preferredLanguages: ['English'],
        favoriteArtists: ['Coldplay'],
        preferredGenres: ['Rock'],
        strictLanguageFiltering: true,
        onboardingCompleted: true,
        onboardingCurrentStep: 3,
      }),
    );

    vi.spyOn(streamingApiClient, 'getMe').mockRejectedValue(new Error('Offline'));
    await useStartupStore.getState().runStartup({ skipSplashDelay: true });

    expect(useStartupStore.getState().state).toBe('READY');
  });

  it('routes returning authenticated user with completed onboarding directly to READY', async () => {
    vi.spyOn(streamingApiClient, 'getMe').mockResolvedValue({
      userId: 'usr_google_1',
      email: 'user@example.com',
      isVerified: true,
      displayName: 'Google User',
      visibility: 'private',
    });
    vi.spyOn(streamingApiClient, 'getMusicPreferences').mockResolvedValue({
      onboardingCompleted: true,
      onboardingVersion: 1,
      onboardingCurrentStep: 3,
      onboardingCompletedAt: '2026-12-26T10:00:00Z',
      preferredLanguages: ['Tamil', 'English'],
      primaryLanguage: 'Tamil',
      favoriteArtists: ['Anirudh Ravichander'],
      preferredGenres: ['Melody'],
      strictLanguageFiltering: true,
      preferencesUpdatedAt: '2026-12-26T10:00:00Z',
    });

    await useStartupStore.getState().runStartup({ skipSplashDelay: true });

    expect(useStartupStore.getState().state).toBe('READY');
    expect(useRecommendationStore.getState().preferredLanguages).toEqual(['Tamil', 'English']);
  });
});
