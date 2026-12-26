import { useEffect, useRef, useState } from 'react';
import { BookOpen, Bookmark, Play, Upload } from 'lucide-react';
import { Badge, Button, Container, Grid, Input, Panel, Stack } from '@relax/ui';
import { useSpokenAudioStore } from '../store/useSpokenAudioStore';

export function AudiobooksPage() {
  const {
    localAudiobooks,
    discoveredAudiobooks,
    bookmarks,
    discoverAudiobooks,
    importLocalAudiobook,
    playAudiobookChapter,
    deleteBookmark,
  } = useSpokenAudioStore();

  const [bookTitle, setBookTitle] = useState('');
  const [bookAuthor, setBookAuthor] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (discoveredAudiobooks.length === 0) {
      void discoverAudiobooks('');
    }
  }, [discoverAudiobooks, discoveredAudiobooks.length]);

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files ?? []);
    if (fileList.length === 0) return;
    const files = fileList.map((f) => ({
      title: f.name.replace(/\.[^.]+$/, ''),
      durationMs: 0,
      sourceUri: URL.createObjectURL(f),
    }));
    importLocalAudiobook({
      title: bookTitle.trim() || fileList[0].name.replace(/\.[^.]+$/, ''),
      author: bookAuthor.trim() || undefined,
      files,
    });
    setBookTitle('');
    setBookAuthor('');
    e.target.value = '';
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
              Audiobooks
            </h1>
          </div>
          <Badge variant="outline">
            <BookOpen className="h-3 w-3 mr-1" /> {localAudiobooks.length} Local Books
          </Badge>
        </header>

        <Panel className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-relax-text-muted">
            Import Local Audiobook (Single or Multi-File with Natural Chapter Ordering)
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <Input
              aria-label="Audiobook title"
              value={bookTitle}
              onChange={(e) => setBookTitle(e.target.value)}
              placeholder="Book title (optional)"
            />
            <Input
              aria-label="Audiobook author"
              value={bookAuthor}
              onChange={(e) => setBookAuthor(e.target.value)}
              placeholder="Author (optional)"
            />
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Upload className="h-3.5 w-3.5" />}
              onClick={() => fileInputRef.current?.click()}
            >
              Select Audio Files
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="audio/*"
              className="hidden"
              onChange={handleFilesSelected}
            />
          </div>
        </Panel>

        <Stack gap="md">
          <h2 className="text-base font-semibold text-relax-text">My Local Audiobooks</h2>
          {localAudiobooks.length === 0 ? (
            <Panel className="text-sm text-relax-text-secondary">
              No local audiobooks imported yet. Select one or more chapter audio files above.
            </Panel>
          ) : (
            localAudiobooks.map((book) => (
              <Panel key={book.id} className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-relax-text">{book.title}</h3>
                    {book.author && <p className="text-xs text-relax-text-secondary">{book.author}</p>}
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={<Play className="h-3.5 w-3.5" />}
                    onClick={() => playAudiobookChapter(book, 0)}
                  >
                    Listen ({book.chapters.length} chapters)
                  </Button>
                </div>
                <div className="divide-y divide-relax-border border border-relax-border">
                  {book.chapters.map((ch) => (
                    <div key={ch.id} className="flex items-center justify-between px-3 py-2 text-xs">
                      <span className="text-relax-text">{ch.title}</span>
                      <Button variant="ghost" size="sm" onClick={() => playAudiobookChapter(book, ch.index)}>
                        Play Chapter
                      </Button>
                    </div>
                  ))}
                </div>
              </Panel>
            ))
          )}
        </Stack>

        {bookmarks.length > 0 && (
          <Stack gap="sm">
            <h2 className="text-base font-semibold text-relax-text flex items-center gap-2">
              <Bookmark className="h-4 w-4" /> Bookmarks ({bookmarks.length})
            </h2>
            {bookmarks.map((bm) => (
              <Panel key={bm.id} className="flex items-center justify-between text-xs">
                <div>
                  <span className="font-medium text-relax-text">{bm.title}</span>
                  <span className="text-relax-text-muted ml-2">
                    @{Math.round(bm.positionMs / 1000)}s
                  </span>
                </div>
                <Button variant="ghost" size="sm" onClick={() => deleteBookmark(bm.id)}>
                  Remove
                </Button>
              </Panel>
            ))}
          </Stack>
        )}

        {discoveredAudiobooks.length > 0 && (
          <Stack gap="sm">
            <h2 className="text-base font-semibold text-relax-text">Public Domain Classics (LibriVox)</h2>
            <Grid cols={3} gap="md">
              {discoveredAudiobooks.slice(0, 6).map((b) => (
                <Panel key={b.id} className="space-y-1">
                  <h3 className="text-sm font-semibold text-relax-text">{b.title}</h3>
                  {b.author && <p className="text-xs text-relax-text-secondary">{b.author}</p>}
                  <Badge variant="outline">Public Domain</Badge>
                </Panel>
              ))}
            </Grid>
          </Stack>
        )}
      </Stack>
    </Container>
  );
}
