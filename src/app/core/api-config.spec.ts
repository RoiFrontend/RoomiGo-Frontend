import { describe, expect, it, afterEach } from 'vitest';
import { getApiBaseUrl } from './api-config';

describe('getApiBaseUrl', () => {
  afterEach(() => localStorage.removeItem('ROOMIX_API_URL'));

  it('uses the local API when running on localhost', () => {
    expect(getApiBaseUrl()).toBe('http://localhost:8081/api/v1');
  });

  it('normalizes an explicitly configured API URL', () => {
    localStorage.setItem('ROOMIX_API_URL', 'https://api.example.com///');
    expect(getApiBaseUrl()).toBe('https://api.example.com');
  });
});
