import { useEffect, useState } from 'react';
import { Radio } from 'lucide-react';
import { Badge, Button, Container, Panel, Section, Spinner, Stack } from '@relax/ui';
import { ScatteredTrackGrid } from '../components/media/ScatteredTrackGrid';
import { useDiscoveryStore } from '../store/useDiscoveryStore';

export function ExplorePage() {
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null);
  const {
    taxonomy,
    trendingSection,
    categorySection,
    categoryLoading,
    loadExploreData,
    loadCategory,
    startRadio,
  } = useDiscoveryStore();
  useEffect(() => {
    void loadExploreData();
  }, [loadExploreData]);

  const handleSelectCategory = (type: 'genres' | 'moods' | 'languages', value: string) => {
    setSelectedLabel(value);
    void loadCategory(type, value);
  };

  return (
    <Container>
      <Stack gap="lg">
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-relax-border pb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-relax-text">Explore</h1>
            <p className="text-sm text-relax-text-secondary mt-1">
              Trending charts, genres, moods, regional languages, and discovery radio.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Radio className="h-3.5 w-3.5" />}
            onClick={() => void startRadio('trending', 'Global Trending')}
          >
            Start Trending Radio
          </Button>
        </header>

        <Section title="Genres">
          <div className="flex flex-wrap gap-2">
            {taxonomy.genres.map((genre) => (
              <Button
                key={genre}
                variant={selectedLabel === genre ? 'primary' : 'outline'}
                size="sm"
                onClick={() => handleSelectCategory('genres', genre)}
              >
                {genre}
              </Button>
            ))}
          </div>
        </Section>

        <Section title="Moods & Activities">
          <div className="flex flex-wrap gap-2">
            {taxonomy.moods.map((mood) => (
              <Button
                key={mood}
                variant={selectedLabel === mood ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => handleSelectCategory('moods', mood)}
              >
                {mood}
              </Button>
            ))}
          </div>
        </Section>

        <Section title="Regional & Languages (Indian & International)">
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {taxonomy.indianLanguages.map((lang) => (
                <Button
                  key={lang}
                  variant={selectedLabel === lang ? 'primary' : 'outline'}
                  size="sm"
                  onClick={() => handleSelectCategory('languages', lang)}
                >
                  {lang}
                </Button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {taxonomy.internationalLanguages.map((lang) => (
                <Button
                  key={lang}
                  variant={selectedLabel === lang ? 'primary' : 'ghost'}
                  size="sm"
                  onClick={() => handleSelectCategory('languages', lang)}
                >
                  {lang}
                </Button>
              ))}
            </div>
          </div>
        </Section>

        {selectedLabel && (
          <Section
            title={`Category: ${selectedLabel}`}
            action={
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Radio className="h-3.5 w-3.5" />}
                onClick={() => void startRadio('genre', selectedLabel)}
              >
                {selectedLabel} Radio
              </Button>
            }
          >
            {categoryLoading ? (
              <Panel className="flex items-center gap-3 py-6 justify-center">
                <Spinner size="md" />
                <span className="text-sm text-relax-text-secondary">Loading {selectedLabel}...</span>
              </Panel>
            ) : categorySection && categorySection.tracks.length > 0 ? (
              <ScatteredTrackGrid tracks={categorySection.tracks} />
            ) : (
              <Panel className="text-sm text-relax-text-secondary">
                No tracks returned for {selectedLabel} from connected providers.
              </Panel>
            )}
          </Section>
        )}

        <Section
          title="Weekly Trending Chart"
          subtitle="Live trending tracks via YouTube"
          action={<Badge variant="outline">{trendingSection?.source ?? 'youtube'}</Badge>}
        >
          {trendingSection && trendingSection.tracks.length > 0 ? (
            <ScatteredTrackGrid tracks={trendingSection.tracks} />
          ) : (
            <Panel className="text-sm text-relax-text-secondary">
              Trending chart unavailable until YouTube API credentials are configured.
            </Panel>
          )}
        </Section>

      </Stack>
    </Container>
  );
}
