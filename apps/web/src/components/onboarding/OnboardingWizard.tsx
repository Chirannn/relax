import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronRight, Disc3, Globe, Music2, Search, Sparkles } from 'lucide-react';
import { Button, Input, Panel, Spinner, Toggle } from '@relax/ui';
import { discoverArtistsForLanguages, type DiscoveredArtist } from '../../services/artistDiscovery';
import { formatEntityRoleLabel } from '../../services/artistClassifier';
import { SUPPORTED_MUSIC_LANGUAGES } from '../../services/languageClassifier';
import { useRecommendationStore } from '../../store/useRecommendationStore';
import { useStartupStore } from '../../store/useStartupStore';

const ONBOARDING_GENRES = [
  'Pop',
  'Melody',
  'Romantic',
  'Hip-Hop',
  'Rap',
  'Rock',
  'Classical',
  'Indie',
  'Electronic',
  'EDM',
  'Jazz',
  'Folk',
  'Film Music',
  'Instrumental',
  'Acoustic',
  'R&B',
  'Devotional',
  'Lo-fi',
];

const LANGUAGE_ARTIST_SUGGESTIONS: Record<string, string[]> = {
  Tamil: ['A. R. Rahman', 'Anirudh Ravichander', 'Yuvan Shankar Raja', 'Ilaiyaraaja', 'Harris Jayaraj', 'Sid Sriram', 'G. V. Prakash Kumar', 'Santhosh Narayanan'],
  English: ['The Weeknd', 'Taylor Swift', 'Coldplay', 'Billie Eilish', 'Drake', 'Dua Lipa', 'Arctic Monkeys', 'Ed Sheeran'],
  Hindi: ['Arijit Singh', 'Pritam', 'Shreya Ghoshal', 'A. R. Rahman', 'Atif Aslam', 'Vishal-Shekhar', 'Sonu Nigam', 'Jubin Nautiyal'],
  Telugu: ['Devi Sri Prasad', 'Thaman S', 'Sid Sriram', 'Anirudh Ravichander', 'M. M. Keeravani', 'Armaan Malik'],
  Malayalam: ['Sushin Shyam', 'Hesham Abdul Wahab', 'K. S. Chithra', 'Gopi Sundar', 'Vineeth Sreenivasan', 'Shaan Rahman'],
  Kannada: ['Vijay Prakash', 'Sanjith Hegde', 'Arjun Janya', 'B. Ajaneesh Loknath', 'Sonu Nigam', 'Raghu Dixit'],
  Punjabi: ['Diljit Dosanjh', 'AP Dhillon', 'Sidhu Moose Wala', 'Karan Aujla', 'Guru Randhawa', 'Shubh'],
  Bengali: ['Arijit Singh', 'Anupam Roy', 'Shreya Ghoshal', 'Fossils', 'Nachiketa Chakraborty', 'Rupam Islam'],
  Marathi: ['Ajay-Atul', 'Shreya Ghoshal', 'Avadhoot Gupte', 'Bela Shende', 'Swapnil Bandodkar'],
  Gujarati: ['Aditya Gadhvi', 'Jigardan Gadhavi', 'Kinjal Dave', 'Sachin-Jigar', 'Kirtidan Gadhvi'],
  Urdu: ['Nusrat Fateh Ali Khan', 'Atif Aslam', 'Rahat Fateh Ali Khan', 'Ali Sethi', 'Abida Parveen'],
  Korean: ['BTS', 'BLACKPINK', 'NewJeans', 'IU', 'Stray Kids', 'SEVENTEEN'],
  Japanese: ['YOASOBI', 'Kenshi Yonezu', 'Ado', 'Fujii Kaze', 'RADWIMPS', 'Official HIGE DANdism'],
  Spanish: ['Bad Bunny', 'Rosalía', 'Karol G', 'Shakira', 'J Balvin', 'Feid'],
  French: ['Stromae', 'Daft Punk', 'Indila', 'Aya Nakamura', 'Angèle', 'Zaz'],
  Arabic: ['Amr Diab', 'Fairuz', 'Nancy Ajram', 'Elissa', 'Tamer Hosny', 'Cairokee'],
};

export function OnboardingWizard() {
  const { state: startupState, completeOnboardingTransition } = useStartupStore();
  const {
    onboardingCurrentStep,
    preferredLanguages,
    favoriteArtists,
    preferredGenres,
    strictLanguageFiltering,
    setOnboardingStep,
    setPreferredLanguages,
    setFavoriteArtists,
    setPreferredGenres,
    setStrictLanguageFiltering,
    completeOnboarding,
  } = useRecommendationStore();

  const [langQuery, setLangQuery] = useState('');
  const [artistQuery, setArtistQuery] = useState('');
  const [customArtist, setCustomArtist] = useState('');
  const [artistLimit, setArtistLimit] = useState(14);
  const [liveArtists, setLiveArtists] = useState<DiscoveredArtist[]>([]);
  const [artistsLoading, setArtistsLoading] = useState(false);
  const [artistsAreLive, setArtistsAreLive] = useState(false);

  useEffect(() => {
    if (onboardingCurrentStep !== 2) return;
    const controller = new AbortController();
    setArtistsLoading(true);
    const timer = window.setTimeout(() => {
      void discoverArtistsForLanguages(
        preferredLanguages,
        artistQuery,
        controller.signal,
        artistLimit,
      )
        .then((res) => {
          if (!controller.signal.aborted) {
            setLiveArtists(res.artists);
            setArtistsAreLive(res.isLive);
            setArtistsLoading(false);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setLiveArtists([]);
            setArtistsAreLive(false);
            setArtistsLoading(false);
          }
        });
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [onboardingCurrentStep, preferredLanguages, artistQuery, artistLimit]);

  const filteredLanguages = useMemo(() => {
    const q = langQuery.trim().toLowerCase();
    return q
      ? SUPPORTED_MUSIC_LANGUAGES.filter((l) => l.toLowerCase().includes(q))
      : [...SUPPORTED_MUSIC_LANGUAGES];
  }, [langQuery]);

  const offlineFallbackArtists = useMemo(() => {
    const all = Array.from(
      new Set(
        preferredLanguages.flatMap((lang) => LANGUAGE_ARTIST_SUGGESTIONS[lang] ?? []),
      ),
    );
    const q = artistQuery.trim().toLowerCase();
    const filtered = q ? all.filter((a) => a.toLowerCase().includes(q)) : all;
    return filtered.slice(0, artistLimit).map(
      (name): DiscoveredArtist => ({
        id: `offline:${name.toLowerCase()}`,
        name,
        hasAvailableMusic: false,
        source: 'offline_suggestion',
      }),
    );
  }, [preferredLanguages, artistQuery, artistLimit]);

  const displayedArtists = liveArtists.length > 0 ? liveArtists : offlineFallbackArtists;

  if (startupState === 'LOADING_PROFILE' || startupState === 'LOADING_PREFERENCES') {
    return (
      <div className="min-h-screen w-full bg-[#000000] text-white flex items-center justify-center">
        <Spinner size="md" label="Loading your profile..." />
      </div>
    );
  }

  if (startupState === 'PREPARING_HOME') {
    return (
      <div className="min-h-screen w-full bg-[#000000] text-white flex flex-col items-center justify-center gap-4 px-4">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-black">
          <Disc3 className="h-7 w-7 animate-spin motion-reduce:animate-none" />
        </div>
        <p className="text-sm font-medium text-white">Preparing your music experience...</p>
      </div>
    );
  }

  const toggleLanguage = (lang: string) => {
    if (preferredLanguages.includes(lang)) {
      setPreferredLanguages(preferredLanguages.filter((l) => l !== lang));
    } else {
      setPreferredLanguages([...preferredLanguages, lang]);
    }
  };

  const toggleArtist = (artist: string) => {
    const exists = favoriteArtists.some((a) => a.toLowerCase() === artist.toLowerCase());
    if (exists) {
      setFavoriteArtists(favoriteArtists.filter((a) => a.toLowerCase() !== artist.toLowerCase()));
    } else {
      setFavoriteArtists([...favoriteArtists, artist]);
    }
  };

  const toggleGenre = (genre: string) => {
    if (preferredGenres.includes(genre)) {
      setPreferredGenres(preferredGenres.filter((g) => g !== genre));
    } else {
      setPreferredGenres([...preferredGenres, genre]);
    }
  };

  const addCustomArtist = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = customArtist.trim();
    if (!clean) return;
    if (!favoriteArtists.some((a) => a.toLowerCase() === clean.toLowerCase())) {
      setFavoriteArtists([...favoriteArtists, clean]);
    }
    setCustomArtist('');
  };

  const handleFinish = async () => {
    completeOnboarding();
    await completeOnboardingTransition();
  };

  return (
    <div className="relax-scattered-shell min-h-screen w-full bg-[#000000] text-white flex items-center justify-center px-4 py-8">
      <Panel elevated className="w-full max-w-2xl rounded-2xl border-white/[0.12] space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-black">
              {onboardingCurrentStep === 1 ? (
                <Globe className="h-5 w-5" />
              ) : onboardingCurrentStep === 2 ? (
                <Music2 className="h-5 w-5" />
              ) : (
                <Sparkles className="h-5 w-5" />
              )}
            </span>
            <div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-relax-text-muted">
                Step {onboardingCurrentStep} of 3
              </p>
              <h1 className="text-xl font-bold text-white">
                {onboardingCurrentStep === 1
                  ? 'Choose your music languages.'
                  : onboardingCurrentStep === 2
                    ? 'Who do you love listening to?'
                    : 'What is your music taste?'}
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {[1, 2, 3].map((s) => (
              <span
                key={s}
                className={`h-1.5 rounded-full transition-all ${
                  s === onboardingCurrentStep ? 'w-6 bg-white' : s < onboardingCurrentStep ? 'w-3 bg-white/60' : 'w-3 bg-white/20'
                }`}
              />
            ))}
          </div>
        </div>

        {onboardingCurrentStep === 1 && (
          <div className="space-y-4">
            <div className="relative">
              <Search className="h-4 w-4 text-relax-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={langQuery}
                onChange={(e) => setLangQuery(e.target.value)}
                placeholder="Search languages..."
                aria-label="Search languages"
                className="pl-9"
              />
            </div>

            <div className="flex flex-wrap gap-2 max-h-56 overflow-y-auto pr-1">
              {filteredLanguages.map((lang) => {
                const idx = preferredLanguages.indexOf(lang);
                const selected = idx !== -1;
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => toggleLanguage(lang)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium border transition-colors ${
                      selected
                        ? 'bg-white text-black border-white'
                        : 'bg-white/[0.03] text-relax-text-secondary border-white/[0.12] hover:text-white hover:border-white/30'
                    }`}
                  >
                    {selected && <Check className="h-3.5 w-3.5" />}
                    <span>{lang}</span>
                    {idx === 0 && (
                      <span className="text-[9px] font-mono uppercase opacity-75">Primary</span>
                    )}
                    {idx > 0 && (
                      <span className="text-[9px] font-mono uppercase opacity-65">Secondary</span>
                    )}
                  </button>
                );
              })}
            </div>

            <Toggle
              checked={strictLanguageFiltering}
              onChange={setStrictLanguageFiltering}
              label="Strict language filtering (exclude unrelated languages from recommendations)"
            />
          </div>
        )}

        {onboardingCurrentStep === 2 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs text-relax-text-secondary">
              <span>
                {artistsAreLive
                  ? `Live catalogue artists for ${preferredLanguages.join(', ')}`
                  : `Offline suggestions for ${preferredLanguages.join(', ')}`}
              </span>
              <span className="font-mono text-white">{favoriteArtists.length} selected</span>
            </div>

            <div className="relative">
              <Search className="h-4 w-4 text-relax-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={artistQuery}
                onChange={(e) => setArtistQuery(e.target.value)}
                placeholder="Search artists..."
                aria-label="Search artists"
                className="pl-9"
              />
            </div>

            {artistsLoading && displayedArtists.length === 0 ? (
              <div className="py-6 flex justify-center">
                <Spinner size="sm" label="Discovering artists..." />
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 max-h-64 overflow-y-auto pr-1">
                {displayedArtists.map((artist) => {
                  const selected = favoriteArtists.some(
                    (a) => a.toLowerCase() === artist.name.toLowerCase(),
                  );
                  const initials = artist.name
                    .split(/\s+/)
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((w) => w[0]?.toUpperCase() ?? '')
                    .join('');
                  return (
                    <button
                      key={artist.id}
                      type="button"
                      onClick={() => toggleArtist(artist.name)}
                      aria-pressed={selected}
                      className={`relative flex flex-col items-center text-center gap-2 rounded-2xl p-3 border transition-colors ${
                        selected
                          ? 'bg-white/[0.12] text-white border-white'
                          : 'bg-white/[0.03] text-relax-text-secondary border-white/[0.10] hover:text-white hover:border-white/30'
                      }`}
                    >
                      {selected && (
                        <span
                          aria-hidden="true"
                          className="absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-full bg-white text-black"
                        >
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                      {artist.imageUrl ? (
                        <img
                          src={artist.imageUrl}
                          alt={artist.name}
                          className="h-14 w-14 rounded-full object-cover border border-white/15"
                        />
                      ) : (
                        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white/[0.08] border border-white/15 text-sm font-semibold text-white">
                          {initials || <Music2 className="h-5 w-5" aria-hidden="true" />}
                        </div>
                      )}
                      <div className="w-full min-w-0">
                        <div className="truncate text-xs font-semibold text-white">
                          {artist.name}
                        </div>
                        <div className="truncate text-[10px] text-relax-text-muted">
                          {formatEntityRoleLabel(artist.entityType)}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {displayedArtists.length >= artistLimit && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setArtistLimit((n) => n + 10)}
              >
                Load More Artists
              </Button>
            )}

            <form onSubmit={addCustomArtist} className="flex gap-2">
              <Input
                value={customArtist}
                onChange={(e) => setCustomArtist(e.target.value)}
                placeholder="Add another artist name..."
                aria-label="Add custom artist"
              />
              <Button type="submit" variant="secondary" size="sm">
                Add
              </Button>
            </form>
          </div>
        )}

        {onboardingCurrentStep === 3 && (
          <div className="flex flex-wrap gap-2 max-h-60 overflow-y-auto pr-1">
            {ONBOARDING_GENRES.map((genre) => {
              const selected = preferredGenres.includes(genre);
              return (
                <button
                  key={genre}
                  type="button"
                  onClick={() => toggleGenre(genre)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium border transition-colors ${
                    selected
                      ? 'bg-white text-black border-white'
                      : 'bg-white/[0.03] text-relax-text-secondary border-white/[0.12] hover:text-white hover:border-white/30'
                  }`}
                >
                  {selected && <Check className="h-3.5 w-3.5" />}
                  <span>{genre}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="flex items-center justify-between pt-3 border-t border-white/[0.08]">
          <div>
            {onboardingCurrentStep > 1 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setOnboardingStep(onboardingCurrentStep === 3 ? 2 : 1)}
              >
                Back
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            {onboardingCurrentStep > 1 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  if (onboardingCurrentStep === 2) setOnboardingStep(3);
                  else void handleFinish();
                }}
              >
                Skip
              </Button>
            )}
            {onboardingCurrentStep < 3 ? (
              <Button
                variant="primary"
                size="sm"
                className="rounded-full"
                disabled={onboardingCurrentStep === 1 && preferredLanguages.length === 0}
                rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
                onClick={() => setOnboardingStep(onboardingCurrentStep === 1 ? 2 : 3)}
              >
                Continue
              </Button>
            ) : (
              <Button
                variant="primary"
                size="sm"
                className="rounded-full"
                onClick={() => void handleFinish()}
              >
                Finish
              </Button>
            )}
          </div>
        </div>
      </Panel>
    </div>
  );
}
