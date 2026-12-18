import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { getSurahAudio, type AyahTiming, type WordTiming } from '../content/db';

export type NowPlaying = { surah: number; ayah: number; position: number | null };

type SurahAudio = { surah: number; url: string; ayahs: AyahTiming[]; words: WordTiming[] };

/** Last item whose start is <= t, by binary search over items sorted by start. */
function lastStartingBefore<T>(items: T[], t: number, start: (x: T) => number): T | undefined {
  let lo = 0;
  let hi = items.length - 1;
  let found: T | undefined;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (start(items[mid]) <= t) {
      found = items[mid];
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found;
}

/**
 * Plays a qari's surah audio and reports which ayah and word is being recited,
 * using the word timings from the verified recitation pack.
 */
export function useRecitation(recitationFile: string | null, repeatAyah: number, playbackRate = 1) {
  const player = useAudioPlayer(null, { updateInterval: 100 });
  const status = useAudioPlayerStatus(player);
  const [surahAudio, setSurahAudio] = useState<SurahAudio | null>(null);
  const [active, setActive] = useState(false);
  const repeatsLeft = useRef(0);
  const repeatingAyah = useRef<number | null>(null);
  // A seek sent before a new file has loaded can be dropped. The target waits here and is checked
  // against the playback position once the file is loaded; see the status listener below.
  const pendingSeek = useRef<{ ms: number; at: number } | null>(null);

  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix',
    }).catch(() => undefined);
  }, []);

  const start = useCallback(
    async (surah: number, ayah: number) => {
      if (!recitationFile) return;
      const data = await getSurahAudio(recitationFile, surah);
      if (!data) return;
      const from = data.ayahs.find((a) => a.ayah === ayah)?.fromMs ?? 0;
      repeatsLeft.current = Math.max(0, repeatAyah - 1);
      repeatingAyah.current = ayah;
      if (surahAudio?.surah !== surah) {
        setSurahAudio({ surah, ...data });
        player.replace({ uri: data.url });
      }
      pendingSeek.current = { ms: from, at: Date.now() };
      await player.seekTo(from / 1000).catch(() => undefined);
      player.play();
      setActive(true);
    },
    [player, recitationFile, repeatAyah, surahAudio?.surah],
  );

  // Make sure the chosen ayah is reached once the file has really loaded (a seek before that can be lost).
  useEffect(() => {
    const sub = player.addListener('playbackStatusUpdate', (st) => {
      const want = pendingSeek.current;
      if (!want || !st.isLoaded) return;
      // Updates from the previous file can still arrive just after replace(); skip those.
      if (Date.now() - want.at < 400) return;
      if (Date.now() - want.at > 8000) {
        pendingSeek.current = null;
        return;
      }
      const off = Math.abs(st.currentTime * 1000 - want.ms);
      if (off <= 1500) {
        pendingSeek.current = null;
        return;
      }
      player.seekTo(want.ms / 1000).catch(() => undefined);
      if (!st.playing) player.play();
    });
    return () => sub.remove();
  }, [player]);

  const stop = useCallback(() => {
    pendingSeek.current = null;
    player.pause();
    setActive(false);
    setSurahAudio(null);
  }, [player]);

  const toggle = useCallback(() => {
    if (status.playing) player.pause();
    else player.play();
  }, [player, status.playing]);

  // Keep the chosen speed, including after a new surah file loads.
  useEffect(() => {
    if (!status.isLoaded) return;
    try {
      player.setPlaybackRate(playbackRate, 'high');
    } catch {
      // Older players without rate control keep normal speed.
    }
  }, [player, playbackRate, status.isLoaded]);

  const ms = status.currentTime * 1000;

  // Work out the ayah and word for this moment, then keep the same object until either changes,
  // so the page only re-renders when the highlight really moves (not on every 100 ms tick).
  const ayahNow = active && surahAudio ? lastStartingBefore(surahAudio.ayahs, ms, (a) => a.fromMs) : undefined;
  const wordNow = ayahNow && surahAudio ? lastStartingBefore(surahAudio.words, ms, (w) => w.startMs) : undefined;
  const nowSurah = ayahNow && surahAudio ? surahAudio.surah : null;
  const nowAyah = ayahNow ? ayahNow.ayah : null;
  const nowPosition = wordNow && ayahNow && wordNow.ayah === ayahNow.ayah && ms <= wordNow.endMs + 150 ? wordNow.position : null;
  const now: NowPlaying | null = useMemo(
    () => (nowSurah != null && nowAyah != null ? { surah: nowSurah, ayah: nowAyah, position: nowPosition } : null),
    [nowSurah, nowAyah, nowPosition],
  );

  // Repeat the current ayah N times, then carry on.
  useEffect(() => {
    if (!surahAudio || !now) return;
    if (repeatingAyah.current !== now.ayah) {
      const prev = surahAudio.ayahs.find((a) => a.ayah === repeatingAyah.current);
      if (prev && repeatsLeft.current > 0) {
        repeatsLeft.current -= 1;
        player.seekTo(prev.fromMs / 1000).catch(() => undefined);
        return;
      }
      repeatingAyah.current = now.ayah;
      repeatsLeft.current = Math.max(0, repeatAyah - 1);
    }
  }, [now, surahAudio, player, repeatAyah]);

  // Continue into the next surah when one ends.
  const surahRef = useRef<number | null>(null);
  useEffect(() => {
    surahRef.current = surahAudio?.surah ?? null;
  }, [surahAudio]);
  useEffect(() => {
    const sub = player.addListener('playbackStatusUpdate', (st) => {
      const surah = surahRef.current;
      if (!st.didJustFinish || surah == null) return;
      if (surah < 114) start(surah + 1, 1).catch(() => undefined);
      else stop();
    });
    return () => sub.remove();
  }, [player, start, stop]);

  return {
    active,
    playing: status.playing,
    loading: active && !status.isLoaded,
    now,
    start,
    stop,
    toggle,
  };
}
