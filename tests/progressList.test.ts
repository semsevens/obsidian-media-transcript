import { describe, expect, it, vi } from 'vitest';
import { ProgressList } from '../src/library/ProgressList';
import type { BackupRun, IndexEntry, Job, RemoteUpload } from '../src/library/client';
import type { ProgressRow } from '../src/library/progress';

function makeHarness(overrides: {
  index?: IndexEntry[];
  jobs?: Job[];
  uploads?: RemoteUpload[];
  runs?: BackupRun[];
} = {}) {
  let indexData = overrides.index ?? [];
  let jobsData = overrides.jobs ?? [];
  let uploadsData = overrides.uploads ?? [];
  const runsData = overrides.runs ?? [];

  const library = {
    configured: true,
    folder: 'me',
    index: vi.fn(async () => indexData),
    jobs: vi.fn(async () => ({ jobs: jobsData, now: 1_700_000_000 })),
    uploads: vi.fn(async () => uploadsData),
    backupRuns: vi.fn(async () => runsData),
    status: vi.fn(async () => null),
    transcribe: vi.fn(async () => null),
    transcribeArchived: vi.fn(async () => null),
  };

  const plugin = {
    library,
    transcriptSync: { remember: vi.fn() },
    uploader: { status: null, pending: [], retryNow: vi.fn() },
    transcripts: { transcriptsFor: () => [] },
    app: { vault: { getFileByPath: () => null, getAllFolders: () => [] } },
  };

  const host = { rerender: vi.fn(), find: vi.fn() };
  const pl = new ProgressList(plugin as never, host);

  return {
    pl,
    library,
    host,
    setUploads: (u: RemoteUpload[]) => { uploadsData = u; },
    setIndex: (i: IndexEntry[]) => { indexData = i; },
    setJobs: (j: Job[]) => { jobsData = j; },
  };
}

describe('ProgressList', () => {
  it('fetches index and backupRuns on full refresh, skips them on lightweight poll', async () => {
    const { pl, library } = makeHarness();

    await pl.refresh(true);
    expect(library.index).toHaveBeenCalledTimes(1);
    expect(library.backupRuns).toHaveBeenCalledTimes(1);
    expect(library.jobs).toHaveBeenCalledTimes(1);
    expect(library.uploads).toHaveBeenCalledTimes(1);

    await pl.refresh(false);
    expect(library.index).toHaveBeenCalledTimes(1);
    expect(library.backupRuns).toHaveBeenCalledTimes(1);
    expect(library.jobs).toHaveBeenCalledTimes(2);
    expect(library.uploads).toHaveBeenCalledTimes(2);
  });

  it('re-fetches index during lightweight poll when a piece upload finishes', async () => {
    const upload: RemoteUpload = { id: 'u1', path: 'me/a.m4a', size: 1000, received: 500 };
    const { pl, library, setUploads } = makeHarness({ uploads: [upload] });

    await pl.refresh(true);
    expect(library.index).toHaveBeenCalledTimes(1);

    // Still uploading: no extra index fetch.
    await pl.refresh(false);
    expect(library.index).toHaveBeenCalledTimes(1);

    // Upload disappeared (finished): index is refreshed once.
    setUploads([]);
    await pl.refresh(false);
    expect(library.index).toHaveBeenCalledTimes(2);
  });

  it('retries failed archived-video transcription jobs via transcribeArchived', async () => {
    const { pl, library, host } = makeHarness();
    await pl.refresh(true);

    const row = {
      vaultPath: null,
      section: 'failed',
      transcribe: {
        state: 'failed',
        job: {
          id: 42,
          vault: 'me',
          path: '_archive/ab/ab1234.mp4',
          state: 'failed',
          outputs: [],
          sourceUrl: 'https://example.com/v',
          title: 'My Video',
          created: 100,
          changed: 200,
        },
      },
    } as unknown as ProgressRow;

    await (pl as unknown as { retry(r: ProgressRow): Promise<void> }).retry(row);
    expect(library.transcribeArchived).toHaveBeenCalledWith('ab/ab1234.mp4', 'https://example.com/v', 'My Video', true);
    expect(library.transcribe).not.toHaveBeenCalled();
    expect(library.index).toHaveBeenCalledTimes(1); // lightweight refresh after retry
    expect(host.rerender).toHaveBeenCalledTimes(1);
  });

  it('retries failed vault transcription jobs via transcribe', async () => {
    const { pl, library, host } = makeHarness();
    await pl.refresh(true);

    const row = {
      vaultPath: '附件/rec.m4a',
      section: 'failed',
      transcribe: { state: 'failed' },
    } as unknown as ProgressRow;

    await (pl as unknown as { retry(r: ProgressRow): Promise<void> }).retry(row);
    expect(library.transcribe).toHaveBeenCalledWith('附件/rec.m4a', true);
    expect(library.transcribeArchived).not.toHaveBeenCalled();
    expect(host.rerender).toHaveBeenCalledTimes(1);
  });
});
