import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const HTTP_PORT = +(process.env.PORT || 8080);
export const RTMP_PORT = +(process.env.RTMP_PORT || 1935);
export const DATA_DIR = process.env.DATA_DIR || path.join(root, 'data');
export const MEDIA_DIR = path.join(DATA_DIR, 'media');
export const THUMB_DIR = path.join(DATA_DIR, 'thumbs');
export const WEB_DIST = process.env.WEB_DIST || path.join(root, '..', 'web', 'dist');
export const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';
// Public RTMP address shown to streamers. Defaults to the host they used to reach the site.
export const PUBLIC_RTMP = process.env.PUBLIC_RTMP || '';
