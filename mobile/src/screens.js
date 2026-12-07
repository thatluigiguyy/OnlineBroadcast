import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, FlatList, Image, KeyboardAvoidingView, Platform, Pressable, RefreshControl,
  ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { VideoView, useVideoPlayer } from 'expo-video';
import { abs, api, fmtNum, getToken, uptime, useSession, wsUrl } from './api';
import { C, s } from './theme';

// ---------- small components ----------
export function Avatar({ ch, size = 36 }) {
  return (
    <View style={[s.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: ch.color, overflow: 'hidden' }, ch.live && s.avatarLive]}>
      {ch.avatar
        ? <Image source={{ uri: abs(ch.avatar) }} style={{ width: '100%', height: '100%' }} />
        : <Text style={{ color: '#fff', fontWeight: '800', fontSize: size * 0.42 }}>{(ch.displayName || '?')[0].toUpperCase()}</Text>}
    </View>
  );
}
const LiveBadge = () => <View style={s.liveBadge}><Text style={s.liveBadgeText}>LIVE</Text></View>;
function Btn({ title, onPress, kind = 'primary', disabled, style }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [s.btn, kind === 'primary' ? s.btnPrimary : s.btnGhost, (pressed || disabled) && { opacity: 0.6 }, style]}>
      <Text style={kind === 'primary' ? s.btnTextPrimary : s.btnText}>{title}</Text>
    </Pressable>
  );
}

function ChannelCard({ ch, onPress }) {
  return (
    <Pressable onPress={onPress} style={s.card}>
      <View style={s.thumb}>
        {ch.thumbnail ? <Image source={{ uri: abs(ch.thumbnail) }} style={StyleSheet.absoluteFill} /> :
          <View style={[StyleSheet.absoluteFill, s.center, { backgroundColor: ch.color + '55' }]}><Avatar ch={ch} size={52} /></View>}
        {ch.live && <View style={{ position: 'absolute', top: 8, left: 8 }}><LiveBadge /></View>}
        <View style={s.viewersPill}><Text style={s.small}>{ch.live ? `${fmtNum(ch.viewers)} watching` : 'Offline'}</Text></View>
      </View>
      <View style={s.cardMeta}>
        <Avatar ch={ch} />
        <View style={{ flex: 1 }}>
          <Text style={s.cardTitle} numberOfLines={1}>{ch.title || `${ch.displayName}'s stream`}</Text>
          <Text style={s.muted}>{ch.displayName} · {ch.category}</Text>
        </View>
      </View>
    </Pressable>
  );
}

// ---------- Home ----------
export function HomeScreen({ navigation }) {
  const { user } = useSession();
  const [sections, setSections] = useState(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [all, following] = await Promise.all([api('/channels'), user ? api('/me/following') : Promise.resolve([])]);
      const live = all.filter((c) => c.live);
      const items = [];
      const followLive = following.filter((c) => c.live);
      if (followLive.length) items.push({ header: 'Live channels you follow' }, ...followLive);
      items.push({ header: 'Live now' });
      if (live.length) items.push(...live); else items.push({ empty: 'Nobody is live right now.' });
      const offline = all.filter((c) => !c.live).slice(0, 10);
      if (offline.length) items.push({ header: 'Channels' }, ...offline);
      setSections(items); setError('');
    } catch (e) { setError(e.message); }
  }, [user]);

  useFocusEffect(useCallback(() => { load(); const t = setInterval(load, 20000); return () => clearInterval(t); }, [load]));

  if (error && !sections) return (
    <View style={[s.screen, s.center, { padding: 24 }]}>
      <Text style={s.h2}>Can't connect</Text>
      <Text style={[s.muted, { textAlign: 'center', marginVertical: 10 }]}>{error}</Text>
      <Btn title="Change server" onPress={() => navigation.navigate('Account')} />
    </View>
  );
  if (!sections) return <View style={[s.screen, s.center]}><ActivityIndicator color={C.accent} /></View>;

  return (
    <FlatList
      style={s.screen}
      contentContainerStyle={{ padding: 14, paddingBottom: 40 }}
      data={sections}
      keyExtractor={(it, i) => it.username ? `${it.username}-${i}` : `h${i}`}
      refreshControl={<RefreshControl refreshing={refreshing} tintColor={C.accent} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      renderItem={({ item }) => item.header ? <Text style={s.section}>{item.header}</Text>
        : item.empty ? <View style={s.emptyBox}><Text style={s.muted}>{item.empty}</Text></View>
        : <ChannelCard ch={item} onPress={() => navigation.navigate('Channel', { name: item.username })} />}
    />
  );
}

// ---------- Player ----------
function LivePlayer({ uri, live }) {
  const player = useVideoPlayer(live ? { uri, contentType: 'hls' } : null, (p) => { p.muted = false; p.play(); });
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    if (!live) return;
    const sub = player.addListener('statusChange', ({ status: st }) => setStatus(st));
    // the playlist may not exist for a few seconds after going live: keep retrying until ready
    const t = setInterval(() => {
      if (player.status === 'error' || player.status === 'idle') { player.replace({ uri, contentType: 'hls' }); player.play(); }
    }, 4000);
    return () => { sub.remove(); clearInterval(t); };
  }, [player, uri, live]);

  return (
    <View style={s.player}>
      {live ? <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls fullscreenOptions={{ enable: true }} allowsPictureInPicture /> : null}
      {(!live || status !== 'readyToPlay') && (
        <View style={[StyleSheet.absoluteFill, s.center]} pointerEvents="none">
          {live ? <><ActivityIndicator color={C.accent} /><Text style={[s.muted, { marginTop: 8 }]}>Connecting to stream…</Text></>
            : <><Text style={s.h2}>Offline</Text><Text style={s.muted}>Follow to know when they go live.</Text></>}
        </View>
      )}
    </View>
  );
}

// ---------- Chat ----------
function useChat(channel, onEvent) {
  const [msgs, setMsgs] = useState([]);
  const [status, setStatus] = useState('connecting');
  const wsRef = useRef(null);
  const evRef = useRef(onEvent); evRef.current = onEvent;
  useEffect(() => {
    let ws, retry, closed = false;
    const connect = () => {
      ws = new WebSocket(wsUrl()); wsRef.current = ws;
      ws.onopen = () => { setStatus('open'); ws.send(JSON.stringify({ type: 'join', channel, token: getToken() })); };
      ws.onmessage = (e) => {
        const m = JSON.parse(e.data);
        if (m.type === 'history') setMsgs(m.messages);
        else if (m.type === 'chat') setMsgs((x) => [...x.slice(-149), m]);
        else if (m.type === 'delete') setMsgs((x) => x.filter((y) => y.id !== m.id));
        else if (m.type === 'follow') setMsgs((x) => [...x, { id: 'f' + Date.now(), system: true, text: `${m.user} just followed!` }]);
        evRef.current && evRef.current(m);
      };
      ws.onclose = () => { if (!closed) { setStatus('reconnecting'); retry = setTimeout(connect, 2500); } };
    };
    connect();
    return () => { closed = true; clearTimeout(retry); ws && ws.close(); };
  }, [channel]);
  const send = (text) => wsRef.current?.readyState === 1 && wsRef.current.send(JSON.stringify({ type: 'chat', text }));
  return { msgs, status, send };
}

// ---------- Channel ----------
export function ChannelScreen({ route, navigation }) {
  const { name } = route.params;
  const { user } = useSession();
  const [ch, setCh] = useState(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const listRef = useRef(null);
  const [, tick] = useState(0);

  const load = useCallback(() => api(`/channels/${name}`).then((c) => { setCh(c); navigation.setOptions({ title: c.displayName }); }).catch((e) => setError(e.message)), [name, navigation]);
  useEffect(() => { load(); }, [load, user?.username]);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(t); }, []);

  const { msgs, status, send } = useChat(name, (m) => {
    if (m.type === 'viewers') setCh((c) => c && { ...c, viewers: m.count });
    if (m.type === 'live') setTimeout(load, m.live ? 1500 : 0);
    if (m.type === 'follow') setCh((c) => c && { ...c, followers: c.followers + 1 });
  });

  const toggleFollow = async () => {
    if (!user) return navigation.navigate('Login');
    try { setCh(await api(`/channels/${name}/follow`, { method: ch.isFollowing ? 'DELETE' : 'POST' })); } catch (e) { setError(e.message); }
  };
  const submit = () => { const t = text.trim(); if (t) { send(t); setText(''); } };

  if (error && !ch) return <View style={[s.screen, s.center]}><Text style={s.muted}>{error}</Text></View>;
  if (!ch) return <View style={[s.screen, s.center]}><ActivityIndicator color={C.accent} /></View>;
  const isOwner = user && user.username.toLowerCase() === ch.username.toLowerCase();

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <LivePlayer uri={abs(ch.hls)} live={ch.live} />
      <View style={s.chInfo}>
        <Avatar ch={ch} size={44} />
        <View style={{ flex: 1 }}>
          <Text style={s.h3} numberOfLines={1}>{ch.title || ch.displayName}</Text>
          <Text style={s.muted} numberOfLines={1}>
            {ch.category}{ch.live ? `  ·  ${fmtNum(ch.viewers)} watching  ·  ${uptime(ch.startedAt)}` : '  ·  offline'}
          </Text>
          <Text style={s.small}>{fmtNum(ch.followers)} followers</Text>
        </View>
        {!isOwner && <Btn title={ch.isFollowing ? 'Following' : 'Follow'} kind={ch.isFollowing ? 'ghost' : 'primary'} onPress={toggleFollow} />}
      </View>
      <FlatList
        ref={listRef}
        style={s.chat}
        contentContainerStyle={{ padding: 10 }}
        data={msgs}
        keyExtractor={(m) => m.id}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        ListEmptyComponent={<Text style={s.muted}>{status === 'open' ? 'Welcome to the chat. Say hi and be kind.' : 'Connecting to chat…'}</Text>}
        renderItem={({ item: m }) => m.system
          ? <Text style={s.chatSystem}>{m.text}</Text>
          : <Text style={s.chatMsg}>{m.badge === 'streamer' ? <Text style={s.streamerTag}> HOST </Text> : null}{m.badge === 'streamer' ? ' ' : ''}<Text style={{ color: m.color, fontWeight: '700' }}>{m.user}</Text>: {m.text}</Text>}
      />
      {user ? (
        <View style={s.chatInput}>
          <TextInput style={[s.input, { flex: 1 }]} value={text} onChangeText={setText} placeholder="Send a message" placeholderTextColor={C.muted} maxLength={300} onSubmitEditing={submit} returnKeyType="send" />
          <Btn title="Chat" onPress={submit} disabled={!text.trim()} />
        </View>
      ) : (
        <Pressable style={s.chatInput} onPress={() => navigation.navigate('Login')}><Text style={[s.link, { flex: 1, textAlign: 'center' }]}>Log in to chat</Text></Pressable>
      )}
    </KeyboardAvoidingView>
  );
}

// ---------- Login / Signup ----------
export function LoginScreen({ navigation }) {
  const { login } = useSession();
  const [signup, setSignup] = useState(false);
  const [username, setU] = useState('');
  const [password, setP] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true); setError('');
    try { await login(username.trim(), password, signup); navigation.goBack(); }
    catch (e) { setError(e.message); }
    setBusy(false);
  };
  return (
    <ScrollView style={s.screen} contentContainerStyle={{ padding: 24, gap: 12 }} keyboardShouldPersistTaps="handled">
      <Text style={s.h1}>{signup ? 'Join OnlineBroadcast' : 'Welcome back'}</Text>
      <Text style={s.muted}>{signup ? 'Watch, chat and follow your favourite streamers.' : 'Log in to chat and follow channels.'}</Text>
      <TextInput style={s.input} placeholder="Username" placeholderTextColor={C.muted} autoCapitalize="none" autoCorrect={false} value={username} onChangeText={setU} textContentType="username" />
      <TextInput style={s.input} placeholder="Password" placeholderTextColor={C.muted} secureTextEntry value={password} onChangeText={setP} textContentType={signup ? 'newPassword' : 'password'} onSubmitEditing={submit} />
      {error ? <Text style={s.error}>{error}</Text> : null}
      <Btn title={busy ? '…' : signup ? 'Create account' : 'Log in'} onPress={submit} disabled={busy || !username || !password} />
      <Pressable onPress={() => setSignup(!signup)}><Text style={[s.link, { textAlign: 'center', marginTop: 8 }]}>{signup ? 'Have an account? Log in' : 'New here? Sign up'}</Text></Pressable>
    </ScrollView>
  );
}

// ---------- Account / settings ----------
export function AccountScreen({ navigation }) {
  const { user, logout, serverUrl, changeServer } = useSession();
  const [url, setUrl] = useState(serverUrl);
  const [msg, setMsg] = useState('');
  const test = async () => {
    await changeServer(url);
    try { await api('/health'); setMsg('Connected'); } catch (e) { setMsg(e.message); }
  };
  return (
    <ScrollView style={s.screen} contentContainerStyle={{ padding: 20, gap: 14 }}>
      {user ? (
        <View style={s.panel}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Avatar ch={user} size={52} />
            <View style={{ flex: 1 }}><Text style={s.h2}>{user.displayName}</Text><Text style={s.muted}>{fmtNum(user.followers)} followers</Text></View>
          </View>
          <Btn title="My channel" kind="ghost" onPress={() => navigation.navigate('Channel', { name: user.username })} />
          <Text style={s.small}>To go live, use OnlineBroadcast Studio or OBS on your PC with the stream key from the OnlineBroadcast website dashboard.</Text>
          <Btn title="Log out" kind="ghost" onPress={logout} />
        </View>
      ) : (
        <View style={s.panel}>
          <Text style={s.h2}>Not logged in</Text>
          <Btn title="Log in / Sign up" onPress={() => navigation.navigate('Login')} />
        </View>
      )}
      <View style={s.panel}>
        <Text style={s.h3}>OnlineBroadcast server</Text>
        <Text style={s.small}>The address of your OnlineBroadcast server. On the same Wi-Fi, use your PC's local IP, e.g. http://192.168.1.20:8080</Text>
        <TextInput style={s.input} value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
        <Btn title="Save & test" onPress={test} />
        {msg ? <Text style={msg === 'Connected' ? s.ok : s.error}>{msg}</Text> : null}
      </View>
    </ScrollView>
  );
}
