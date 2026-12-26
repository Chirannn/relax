import { useState } from 'react';
import { Check, ChevronRight, Globe, Music2, Sparkles } from 'lucide-react';
import { Button, Input, Panel } from '@relax/ui';
import { SUPPORTED_MUSIC_LANGUAGES } from '../../services/languageClassifier';
import { useRecommendationStore } from '../../store/useRecommendationStore';

const SUGGESTED_GENRES = [
  'Pop',
  'Indie',
  'Lo-fi',
  'Rock',
  'Hip-Hop',
  'Classical',
  'Electronic',
  'Ambient',
  'Jazz',
];

export function LanguageOnboardingCard() {
  const {
    onboardingCompleted,
    preferredLanguages,
    favoriteArtists,
    preferredGenres,
    setPreferredLanguages,
    setFavoriteArtists,
    setPreferredGenres,
    completeOnboarding,
  } = useRecommendationStore();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [artistInput, setArtistInput] = useState('');

  if (onboardingCompleted) return null;

  const toggleLanguage = (lang: string) => {
    if (preferredLanguages.includes(lang)) {
      setPreferredLanguages(preferredLanguages.filter((l) => l !== lang));
    } else {
      setPreferredLanguages([...preferredLanguages, lang]);
    }
  };

  const toggleGenre = (genre: string) => {
    if (preferredGenres.includes(genre)) {
      setPreferredGenres(preferredGenres.filter((g) => g !== genre));
    } else {
      setPreferredGenres([...preferredGenres, genre]);
    }
  };

  const addArtist = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = artistInput.trim();
    if (!clean) return;
    if (!favoriteArtists.some((a) => a.toLowerCase() === clean.toLowerCase())) {
      setFavoriteArtists([...favoriteArtists, clean]);
    }
    setArtistInput('');
  };

  return (
    <Panel elevated className="rounded-2xl border-white/[0.14] space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-black">
            {step === 1 ? (
              <Globe className="h-4 w-4" />
            ) : step === 2 ? (
              <Music2 className="h-4 w-4" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
          </span>
          <div>
            <p className="text-[11px] font-mono uppercase tracking-wider text-relax-text-muted">
              Personalize RELAX · Step {step} of 3
            </p>
            <h2 className="text-base font-semibold text-white">
              {step === 1
                ? 'Choose your music languages'
                : step === 2
                  ? 'Add favorite artists (optional)'
                  : 'Select favorite genres (optional)'}
            </h2>
          </div>
        </div>
        <Button variant="ghost" size="sm" onClick={completeOnboarding}>
          Skip
        </Button>
      </div>

      {step === 1 && (
        <div className="space-y-3">
          <p className="text-xs text-relax-text-secondary">
            Strict language filtering is enabled by default so recommendations match only your selected languages.
          </p>
          <div className="flex flex-wrap gap-2">
            {SUPPORTED_MUSIC_LANGUAGES.map((lang) => {
              const idx = preferredLanguages.indexOf(lang);
              const selected = idx !== -1;
              return (
                <button
                  key={lang}
                  type="button"
                  onClick={() => toggleLanguage(lang)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium border transition-colors ${
                    selected
                      ? 'bg-white text-black border-white'
                      : 'bg-white/[0.03] text-relax-text-secondary border-white/[0.12] hover:text-white hover:border-white/30'
                  }`}
                >
                  {selected && <Check className="h-3 w-3" />}
                  <span>{lang}</span>
                  {idx === 0 && (
                    <span className="text-[9px] font-mono uppercase opacity-75">Primary</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-3">
          <form onSubmit={addArtist} className="flex gap-2">
            <Input
              value={artistInput}
              onChange={(e) => setArtistInput(e.target.value)}
              placeholder="Enter an artist name (e.g. A. R. Rahman, Anirudh)..."
              aria-label="Favorite artist input"
            />
            <Button type="submit" variant="secondary" size="sm">
              Add
            </Button>
          </form>
          {favoriteArtists.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {favoriteArtists.map((artist) => (
                <button
                  key={artist}
                  type="button"
                  onClick={() => setFavoriteArtists(favoriteArtists.filter((a) => a !== artist))}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white text-black px-3 py-1 text-xs font-medium"
                >
                  <span>{artist}</span>
                  <span aria-hidden="true">×</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {step === 3 && (
        <div className="flex flex-wrap gap-2">
          {SUGGESTED_GENRES.map((genre) => {
            const selected = preferredGenres.includes(genre);
            return (
              <button
                key={genre}
                type="button"
                onClick={() => toggleGenre(genre)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium border transition-colors ${
                  selected
                    ? 'bg-white text-black border-white'
                    : 'bg-white/[0.03] text-relax-text-secondary border-white/[0.12] hover:text-white hover:border-white/30'
                }`}
              >
                {selected && <Check className="h-3 w-3" />}
                <span>{genre}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="flex items-center justify-between pt-2 border-t border-white/[0.08]">
        <div>
          {step > 1 && (
            <Button variant="ghost" size="sm" onClick={() => setStep((s) => (s === 3 ? 2 : 1))}>
              Back
            </Button>
          )}
        </div>
        <div className="flex items-center gap-2">
          {step < 3 ? (
            <Button
              variant="primary"
              size="sm"
              className="rounded-full"
              rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
              onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
            >
              Continue
            </Button>
          ) : (
            <Button
              variant="primary"
              size="sm"
              className="rounded-full"
              onClick={completeOnboarding}
            >
              Open Personalized Home
            </Button>
          )}
        </div>
      </div>
    </Panel>
  );
}
