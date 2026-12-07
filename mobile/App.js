import { StatusBar } from 'expo-status-bar';
import { Pressable, Text } from 'react-native';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SessionProvider, useSession } from './src/api';
import { HomeScreen, ChannelScreen, LoginScreen, AccountScreen, Avatar } from './src/screens';
import { C } from './src/theme';

const Stack = createNativeStackNavigator();
const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: C.bg, card: '#121219', primary: C.accent, border: C.line, text: C.text } };

function HeaderAccount({ navigation }) {
  const { user } = useSession();
  return (
    <Pressable onPress={() => navigation.navigate('Account')} hitSlop={10}>
      {user ? <Avatar ch={user} size={30} /> : <Text style={{ color: '#c4b5fd', fontWeight: '700' }}>Log in</Text>}
    </Pressable>
  );
}

function Root() {
  const { ready } = useSession();
  if (!ready) return null;
  return (
    <NavigationContainer theme={theme}>
      <Stack.Navigator screenOptions={{ headerTintColor: C.text, contentStyle: { backgroundColor: C.bg } }}>
        <Stack.Screen name="Home" component={HomeScreen} options={({ navigation }) => ({ title: 'OnlineBroadcast', headerTitleStyle: { fontWeight: '800' }, headerRight: () => <HeaderAccount navigation={navigation} /> })} />
        <Stack.Screen name="Channel" component={ChannelScreen} options={{ title: '' }} />
        <Stack.Screen name="Login" component={LoginScreen} options={{ title: '', presentation: 'modal' }} />
        <Stack.Screen name="Account" component={AccountScreen} options={{ title: 'Account' }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <StatusBar style="light" />
        <Root />
      </SessionProvider>
    </SafeAreaProvider>
  );
}
