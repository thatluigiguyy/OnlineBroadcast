import { StyleSheet } from 'react-native';

// Silver liquid glass palette (matches OnlineBroadcast Studio and the website).
export const C = {
  bg: '#101013', bg2: '#16161a', panel: 'rgba(255,255,255,0.06)', line: 'rgba(255,255,255,0.12)',
  text: '#f2f2f7', muted: '#8e8e93', silver: '#e4e4e8', silverDark: '#1c1c1e', blue: '#0a84ff', live: '#ff453a', ok: '#30d158',
};

const glass = { backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.18)' };

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  center: { alignItems: 'center', justifyContent: 'center' },
  h1: { color: C.text, fontSize: 30, fontWeight: '700', letterSpacing: -0.5 },
  h2: { color: C.text, fontSize: 20, fontWeight: '700' },
  h3: { color: C.text, fontSize: 16, fontWeight: '600' },
  muted: { color: C.muted, fontSize: 13 },
  small: { color: C.muted, fontSize: 12 },
  link: { color: C.text, fontWeight: '600', textDecorationLine: 'underline' },
  error: { color: '#ff8a80', backgroundColor: 'rgba(255,69,58,0.14)', padding: 10, borderRadius: 12, overflow: 'hidden' },
  ok: { color: C.ok },
  section: { color: C.text, fontSize: 18, fontWeight: '700', marginTop: 20, marginBottom: 12 },
  emptyBox: { ...glass, padding: 24, borderRadius: 20, alignItems: 'center' },
  avatar: { alignItems: 'center', justifyContent: 'center' },
  avatarLive: { borderWidth: 2, borderColor: C.live },
  liveBadge: { backgroundColor: C.live, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  liveBadgeText: { color: '#fff', fontWeight: '700', fontSize: 11 },
  btn: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  btnPrimary: { backgroundColor: C.silver, borderWidth: StyleSheet.hairlineWidth, borderColor: '#ffffff' },
  btnGhost: { ...glass },
  btnText: { color: C.text, fontWeight: '600' },
  btnTextPrimary: { color: C.silverDark, fontWeight: '700' },
  card: { marginBottom: 20 },
  thumb: { aspectRatio: 16 / 9, borderRadius: 18, overflow: 'hidden', backgroundColor: '#000', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.18)' },
  viewersPill: { position: 'absolute', bottom: 8, left: 8, backgroundColor: 'rgba(20,20,24,0.6)', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  cardMeta: { flexDirection: 'row', gap: 10, marginTop: 10, alignItems: 'center' },
  cardTitle: { color: C.text, fontWeight: '600', fontSize: 15 },
  player: { width: '100%', aspectRatio: 16 / 9, backgroundColor: '#000' },
  chInfo: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  chat: { flex: 1, backgroundColor: C.bg2 },
  chatMsg: { color: C.text, paddingVertical: 3, fontSize: 14, lineHeight: 20 },
  streamerTag: { color: C.silverDark, backgroundColor: C.silver, fontSize: 10, fontWeight: '800', borderRadius: 4, overflow: 'hidden' },
  chatSystem: { ...glass, color: C.text, fontWeight: '600', padding: 8, borderRadius: 12, marginVertical: 4, overflow: 'hidden' },
  chatInput: { flexDirection: 'row', gap: 8, padding: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, backgroundColor: C.bg2, alignItems: 'center' },
  input: { backgroundColor: 'rgba(0,0,0,0.3)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.2)', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, color: C.text, fontSize: 15 },
  panel: { ...glass, borderRadius: 22, padding: 18, gap: 12 },
});
