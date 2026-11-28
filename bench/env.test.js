import { describe, it, expect } from 'vitest';
import { parseEnv } from './env.js';

describe('parseEnv', () => {
  it('reads keys, quotes, comments and CRLF', () => {
    expect(parseEnv('# c\r\nGROQ_API_KEY="abc"\r\nexport X=1\n\nBAD\n=no')).toEqual({ GROQ_API_KEY: 'abc', X: '1' });
  });
  it('handles empty and missing text', () => {
    expect(parseEnv('')).toEqual({});
    expect(parseEnv(undefined)).toEqual({});
  });
});
