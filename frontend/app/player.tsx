import React, { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  StatusBar as RNStatusBar,
  Dimensions,
  Pressable,
  PanResponder,
} from 'react-native';
import { Video, ResizeMode, AVPlaybackStatus } from 'expo-av';
import * as ScreenOrientation from 'expo-screen-orientation';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { api } from '../src/api';
import { Colors } from '../src/theme';
import { loadVttCues, cueAtTime, VttCue } from '../src/vtt';

const { width: W, height: H } = Dimensions.get('window');

function formatTime(ms: number) {
  if (!ms || !isFinite(ms)) return '0:00';
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function Player() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    animeId: string;
    episodeId: string;
    title: string;
    episodeTitle: string;
    videoUrl: string;
    subtitleUrl?: string;
  }>();

  const videoUrl = String(params.videoUrl || '');
  const subtitleUrl = String(params.subtitleUrl || '').trim();
  const isHls = useMemo(() => /\.m3u8(\?|$)/i.test(videoUrl), [videoUrl]);

  const videoRef = useRef<Video | null>(null);
  const [status, setStatus] = useState<AVPlaybackStatus | null>(null);
  const [showControls, setShowControls] = useState(true);
  const [loading, setLoading] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [barWidth, setBarWidth] = useState(1);
  const [ccEnabled, setCcEnabled] = useState(!!subtitleUrl);
  const [cues, setCues] = useState<VttCue[]>([]);
  const [ccLoading, setCcLoading] = useState(false);
  const hideTimer = useRef<any>(null);

  const isLoaded = status?.isLoaded === true;
  const isPlaying = isLoaded && (status as any)?.isPlaying;
  const positionMs = isLoaded ? (status as any)?.positionMillis ?? 0 : 0;
  const durationMs = isLoaded ? (status as any)?.durationMillis ?? 0 : 0;

  const currentCue = useMemo(
    () => (ccEnabled && cues.length ? cueAtTime(cues, positionMs) : ''),
    [ccEnabled, cues, positionMs]
  );

  // Load VTT cues when subtitle URL present
  useEffect(() => {
    if (!subtitleUrl) {
      setCues([]);
      return;
    }
    setCcLoading(true);
    loadVttCues(subtitleUrl)
      .then(setCues)
      .finally(() => setCcLoading(false));
  }, [subtitleUrl]);

  // Auto-hide controls
  const scheduleHide = useCallback(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setShowControls(false), 3500);
  }, []);

  useEffect(() => {
    if (showControls) scheduleHide();
    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [showControls, scheduleHide]);

  // Save history every 5 seconds
  useEffect(() => {
    if (!isLoaded || !durationMs || !params.animeId || !params.episodeId) return;
    const progress = durationMs > 0 ? positionMs / durationMs : 0;
    const t = setTimeout(() => {
      api
        .updateHistory(
          String(params.animeId),
          String(params.episodeId),
          Math.min(1, Math.max(0, progress)),
          Math.floor(durationMs / 1000)
        )
        .catch(() => {});
    }, 5000);
    return () => clearTimeout(t);
  }, [positionMs, durationMs, isLoaded, params.animeId, params.episodeId]);

  // Restore orientation on unmount
  useEffect(() => {
    return () => {
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
    };
  }, []);

  const togglePlay = async () => {
    if (!videoRef.current || !isLoaded) return;
    if (isPlaying) await videoRef.current.pauseAsync();
    else await videoRef.current.playAsync();
    setShowControls(true);
  };

  const toggleFullscreen = async () => {
    try {
      if (fullscreen) {
        await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
        setFullscreen(false);
      } else {
        await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE);
        setFullscreen(true);
      }
    } catch {}
  };

  const seekBy = async (deltaMs: number) => {
    if (!videoRef.current || !isLoaded) return;
    const target = Math.max(0, Math.min(durationMs, positionMs + deltaMs));
    await videoRef.current.setPositionAsync(target);
    setShowControls(true);
  };

  // Drag to seek
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => setShowControls(true),
      onPanResponderMove: (_, g) => {
        if (!videoRef.current || !durationMs || !barWidth) return;
        const ratio = Math.max(0, Math.min(1, g.moveX / barWidth));
        videoRef.current.setPositionAsync(ratio * durationMs);
      },
    })
  ).current;

  const onBack = async () => {
    if (fullscreen) {
      await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
    }
    router.back();
  };

  return (
    <View style={styles.root} testID="player-screen">
      <RNStatusBar hidden />
      <Pressable style={styles.playerArea} onPress={() => setShowControls((s) => !s)}>
        <Video
          ref={videoRef}
          source={{
            uri: videoUrl,
            overrideFileExtensionAndroid: isHls ? 'm3u8' : undefined,
          }}
          style={StyleSheet.absoluteFillObject}
          resizeMode={ResizeMode.CONTAIN}
          useNativeControls={false}
          shouldPlay
          onLoadStart={() => setLoading(true)}
          onLoad={() => setLoading(false)}
          onPlaybackStatusUpdate={(s) => setStatus(s)}
          onError={() => setLoading(false)}
        />

        {/* VTT caption overlay (cross-platform) */}
        {ccEnabled && currentCue ? (
          <View style={styles.ccBox} pointerEvents="none">
            <Text style={styles.ccText}>{currentCue}</Text>
          </View>
        ) : null}

        {loading ? (
          <View style={styles.centerOverlay}>
            <ActivityIndicator size="large" color={Colors.primary} />
          </View>
        ) : null}

        {showControls ? (
          <>
            <LinearGradient
              colors={['rgba(0,0,0,0.7)', 'transparent', 'rgba(0,0,0,0.85)']}
              style={StyleSheet.absoluteFillObject}
              pointerEvents="none"
            />
            <View style={styles.topBar}>
              <TouchableOpacity onPress={onBack} style={styles.iconBtn} testID="player-back">
                <Ionicons name="chevron-back" size={26} color="#fff" />
              </TouchableOpacity>
              <View style={{ flex: 1, marginHorizontal: 10 }}>
                <Text numberOfLines={1} style={styles.titleTxt}>
                  {params.title}
                </Text>
                <View style={styles.subRow}>
                  <Text numberOfLines={1} style={styles.epTxt}>
                    {params.episodeTitle}
                  </Text>
                  <View style={[styles.fmtPill, isHls ? styles.fmtHls : styles.fmtMp4]}>
                    <Text style={styles.fmtPillTxt}>{isHls ? 'HLS' : 'MP4'}</Text>
                  </View>
                </View>
              </View>
              {subtitleUrl ? (
                <TouchableOpacity
                  onPress={() => setCcEnabled((v) => !v)}
                  style={[styles.iconBtn, ccEnabled && styles.iconBtnActive]}
                  testID="player-cc"
                >
                  <Ionicons
                    name={ccLoading ? 'hourglass-outline' : 'chatbubble-ellipses'}
                    size={18}
                    color={ccEnabled ? '#fff' : 'rgba(255,255,255,0.6)'}
                  />
                  <Text style={[styles.ccLabel, ccEnabled && { color: '#fff' }]}>CC</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                onPress={toggleFullscreen}
                style={styles.iconBtn}
                testID="player-fullscreen"
              >
                <Ionicons name={fullscreen ? 'contract' : 'expand'} size={22} color="#fff" />
              </TouchableOpacity>
            </View>

            <View style={styles.centerControls} pointerEvents="box-none">
              <TouchableOpacity
                onPress={() => seekBy(-10000)}
                style={styles.sideBtn}
                testID="player-rewind"
              >
                <Ionicons name="play-back" size={26} color="#fff" />
                <Text style={styles.seekTxt}>10</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={togglePlay} style={styles.playBtn} testID="player-playpause">
                <Ionicons name={isPlaying ? 'pause' : 'play'} size={36} color="#fff" />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => seekBy(10000)}
                style={styles.sideBtn}
                testID="player-forward"
              >
                <Ionicons name="play-forward" size={26} color="#fff" />
                <Text style={styles.seekTxt}>10</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.bottomBar}>
              <Text style={styles.timeTxt}>{formatTime(positionMs)}</Text>
              <View
                style={styles.progressBar}
                onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
                {...panResponder.panHandlers}
              >
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${durationMs > 0 ? (positionMs / durationMs) * 100 : 0}%`,
                    },
                  ]}
                />
                <View
                  style={[
                    styles.progressThumb,
                    {
                      left: `${durationMs > 0 ? (positionMs / durationMs) * 100 : 0}%`,
                    },
                  ]}
                />
              </View>
              <Text style={styles.timeTxt}>{formatTime(durationMs)}</Text>
            </View>
          </>
        ) : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  playerArea: { flex: 1, backgroundColor: '#000' },
  centerOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    padding: 14,
    paddingTop: 40,
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  titleTxt: { color: '#fff', fontWeight: '800', fontSize: 15 },
  epTxt: { color: 'rgba(255,255,255,0.7)', fontSize: 12, marginTop: 2 },
  centerControls: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 40,
  },
  sideBtn: { alignItems: 'center' },
  seekTxt: { color: '#fff', fontSize: 10, marginTop: 2, fontWeight: '700' },
  playBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(225,29,72,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: 16,
    paddingBottom: 28,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  timeTxt: { color: '#fff', fontSize: 12, fontWeight: '700', minWidth: 44 },
  progressBar: {
    flex: 1,
    height: 18,
    justifyContent: 'center',
  },
  progressFill: {
    height: 4,
    backgroundColor: Colors.primary,
    borderRadius: 2,
    position: 'absolute',
    left: 0,
  },
  progressThumb: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: Colors.primary,
    marginLeft: -7,
    top: 2,
    borderWidth: 2,
    borderColor: '#fff',
  },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fmtPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  fmtPillTxt: { color: '#fff', fontSize: 9, fontWeight: '900', letterSpacing: 0.5 },
  fmtHls: { backgroundColor: 'rgba(16,185,129,0.35)', borderWidth: 1, borderColor: '#10B981' },
  fmtMp4: { backgroundColor: 'rgba(59,130,246,0.35)', borderWidth: 1, borderColor: '#3B82F6' },
  iconBtnActive: { backgroundColor: 'rgba(225,29,72,0.6)' },
  ccLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 8, fontWeight: '900', marginTop: 1 },
  ccBox: {
    position: 'absolute',
    left: 20,
    right: 20,
    bottom: 110,
    alignItems: 'center',
    pointerEvents: 'none' as any,
  },
  ccText: {
    backgroundColor: 'rgba(0,0,0,0.75)',
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 6,
    maxWidth: '100%',
  },
});
