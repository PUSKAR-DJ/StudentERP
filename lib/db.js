// lib/db.js
//
// Since this project is JS-only (no TypeScript), nothing catches a
// misread `error` object at compile time. This wrapper forces every
// call site to handle errors the same way, instead of repeating
// `if (error) {...}` differently in 40 different screens.
//
// Extended with simple read-only offline fallback caching using AsyncStorage.

import AsyncStorage from '@react-native-async-storage/async-storage';

export async function safeQuery(queryPromise, cacheKey = null) {
  try {
    const { data, error } = await queryPromise;
    if (error) {
      throw error;
    }
    
    // Save to local cache in background if cache key is provided
    if (cacheKey && data !== null && data !== undefined) {
      AsyncStorage.setItem(`cache:${cacheKey}`, JSON.stringify(data)).catch((cacheErr) => {
        console.warn('AsyncStorage cache write failed:', cacheErr.message);
      });
    }
    
    return data;
  } catch (err) {
    if (cacheKey) {
      console.warn(`Query failed. Attempting offline cache fallback for key: ${cacheKey}`);
      try {
        const cachedValue = await AsyncStorage.getItem(`cache:${cacheKey}`);
        if (cachedValue !== null) {
          return JSON.parse(cachedValue);
        }
      } catch (cacheReadErr) {
        console.error('AsyncStorage cache read failed:', cacheReadErr.message);
      }
    }
    throw err;
  }
}
