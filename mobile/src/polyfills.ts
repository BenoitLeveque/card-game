// mqtt.js (version navigateur, choisie par Metro) a besoin de URL et Buffer.
import 'react-native-url-polyfill/auto';
import { Buffer } from 'buffer';

const g = globalThis as unknown as { Buffer?: typeof Buffer };
if (!g.Buffer) g.Buffer = Buffer;
