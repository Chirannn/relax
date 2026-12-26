import { useEffect, useState } from 'react';
import { Download, Play, Plus, Radio, Rss, Search } from 'lucide-react';
import { Badge, Button, Container, Grid, Input, Panel, Stack, Tabs } from '@relax/ui';
import { useOfflineStore } from '../store/useOfflineStore';
import { useSpokenAudioStore } from '../store/useSpokenAudioStore';

export function PodcastsPage() {
  const {
    discoveredPodcasts,
    subscriptions,
    loading,
    error,
    discoverPodcasts,
    loadSubscriptions,
    subscribeFeed,
    playEpisode,
  } = useSpokenAudioStore();
  const { enqueueDownload } = useOfflineStore();

  const [tab, setTab] = useState('subscriptions');
  const [searchTerm, setSearchTerm] = useState('');
  const [rssUrl, setRssUrl] = useState('');
  const [rssMsg, setRssMsg] = useState<string | null>(null);

  useEffect(() => {
    void loadSubscriptions();
    if (discoveredPodcasts.length === 0) {
      void discoverPodcasts('technology');
    }
  }, [loadSubscriptions, discoverPodcasts, discoveredPodcasts.length]);

  const handleSubscribeRss = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rssUrl.trim()) return;
    setRssMsg(null);
    try {
      await subscribeFeed(rssUrl.trim());
      setRssUrl('');
      setRssMsg('Subscribed to RSS feed.');
    } catch (err) {
      setRssMsg(err instanceof Error ? err.message : 'Failed to subscribe');
    }
  };

  return (
    <Container>
      <Stack gap="lg">
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-relax-border pb-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-relax-text-muted">
              Spoken Audio
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-relax-text mt-1">
              Podcasts
            </h1>
          </div>
          <Badge variant="outline">
            <Radio className="h-3 w-3 mr-1" /> {subscriptions.length} Subscriptions
          </Badge>
        </header>

        <Panel className="space-y-3">
          <form onSubmit={(e) => void handleSubscribeRss(e)} className="flex flex-col sm:flex-row gap-2">
            <Input
              aria-label="Podcast RSS feed URL"
              value={rssUrl}
              onChange={(e) => setRssUrl(e.target.value)}
              placeholder="Subscribe by public RSS feed URL (https://...)..."
            />
            <Button type="submit" variant="primary" size="sm" leftIcon={<Rss className="h-3.5 w-3.5" />} disabled={loading}>
              Subscribe RSS
            </Button>
          </form>
          {rssMsg && <p className="text-xs text-relax-text-secondary">{rssMsg}</p>}
          {error && <p className="text-xs text-relax-text-secondary">{error}</p>}
        </Panel>

        <Tabs
          activeId={tab}
          onChange={setTab}
          items={[
            {
              id: 'subscriptions',
              label: `Subscriptions (${subscriptions.length})`,
              content: (
                <Stack gap="md">
                  {subscriptions.length === 0 ? (
                    <Panel className="text-sm text-relax-text-secondary">
                      No podcast subscriptions yet. Discover podcasts or add a public RSS feed URL above.
                    </Panel>
                  ) : (
                    subscriptions.map((show) => (
                      <Panel key={show.id} className="space-y-3">
                        <div className="flex items-center justify-between">
                          <div>
                            <h2 className="text-base font-semibold text-relax-text">{show.title}</h2>
                            {show.author && <p className="text-xs text-relax-text-secondary">{show.author}</p>}
                          </div>
                          <Badge variant="outline">{show.episodes.length} episodes</Badge>
                        </div>
                        <div className="divide-y divide-relax-border border border-relax-border">
                          {show.episodes.slice(0, 5).map((ep) => (
                            <div key={ep.id} className="flex items-center justify-between gap-3 px-3 py-2">
                              <div className="min-w-0">
                                <p className="text-sm text-relax-text truncate">{ep.title}</p>
                                {ep.publishedAt && (
                                  <p className="text-[11px] text-relax-text-muted">{ep.publishedAt}</p>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  leftIcon={<Download className="h-3 w-3" />}
                                  onClick={() =>
                                    void enqueueDownload({
                                      contentId: ep.id,
                                      category: 'podcast',
                                      title: ep.title,
                                      subtitle: show.title,
                                      providerId: 'rss',
                                      sourceUrl: ep.audioUrl,
                                    })
                                  }
                                >
                                  Download
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  leftIcon={<Play className="h-3 w-3" />}
                                  onClick={() => playEpisode(ep, show.title)}
                                >
                                  Play
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </Panel>
                    ))
                  )}
                </Stack>
              ),
            },
            {
              id: 'discover',
              label: 'Discover Podcasts',
              content: (
                <Stack gap="md">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void discoverPodcasts(searchTerm || 'technology');
                    }}
                    className="flex gap-2"
                  >
                    <Input
                      aria-label="Search podcasts"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Search podcasts by topic or show..."
                    />
                    <Button type="submit" variant="primary" size="sm" leftIcon={<Search className="h-3.5 w-3.5" />}>
                      Search
                    </Button>
                  </form>

                  <Grid cols={3} gap="md">
                    {discoveredPodcasts.map((show) => (
                      <Panel key={show.id} className="flex flex-col justify-between space-y-3">
                        <div>
                          <h3 className="text-sm font-semibold text-relax-text">{show.title}</h3>
                          {show.author && <p className="text-xs text-relax-text-secondary mt-1">{show.author}</p>}
                        </div>
                        {show.feedUrl && (
                          <Button
                            variant="outline"
                            size="sm"
                            leftIcon={<Plus className="h-3.5 w-3.5" />}
                            onClick={() => void subscribeFeed(show.feedUrl!)}
                          >
                            Subscribe
                          </Button>
                        )}
                      </Panel>
                    ))}
                  </Grid>
                </Stack>
              ),
            },
          ]}
        />
      </Stack>
    </Container>
  );
}
