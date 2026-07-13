// lib/supabaseClient.js
//
// Install first:
//   npx expo install @supabase/supabase-js @react-native-async-storage/async-storage react-native-url-polyfill
//
// react-native-url-polyfill is required — supabase-js expects browser-
// standard URL support that React Native's JS engine doesn't provide
// natively. Without it, requests fail with cryptic URL parsing errors.

import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Replace with your actual project values (Dashboard → Settings → API).
// Do NOT put the service_role key here — anon key only, ever, in the app.
export const SUPABASE_URL = 'https://qkpjsasrjelajpcbeymk.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFrcGpzYXNyamVsYWpwY2JleW1rIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM4MzEzOTIsImV4cCI6MjA5OTQwNzM5Mn0.vg8JEYROmN4yi4Q-WSe0R1n4xLtenARxLTU0G8awPyc';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false, // not applicable in RN, avoids a console warning
  },
});
