import Constants from 'expo-constants';

type Extra = { contentBaseUrl?: string; contentPublicKey?: string };

const extra = (Constants.expoConfig?.extra ?? {}) as Extra;

function withSlash(url: string): string {
  return url.endsWith('/') ? url : `${url}/`;
}

export const contentBaseUrl = withSlash(extra.contentBaseUrl ?? '');
export const contentPublicKeyHex = extra.contentPublicKey ?? '';


export function isContentConfigured(): boolean {
  return (
    /^https?:\/\//.test(contentBaseUrl) &&
    !contentBaseUrl.includes('YOUR-CDN') &&
    /^[0-9a-f]{64}$/i.test(contentPublicKeyHex)
  );
}
