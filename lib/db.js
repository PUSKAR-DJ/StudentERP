// lib/db.js
//
// Since this project is JS-only (no TypeScript), nothing catches a
// misread `error` object at compile time. This wrapper forces every
// call site to handle errors the same way, instead of repeating
// `if (error) {...}` differently in 40 different screens.

export async function safeQuery(queryPromise) {
  const { data, error } = await queryPromise;
  if (error) {
    console.error('DB error:', error.message);
    throw error;
  }
  return data;
}
