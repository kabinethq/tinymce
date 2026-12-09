import type { KabinetPlugin } from '@kabinet/vue'
import TinyMce from './TinyMce.vue'

/** A RichEditor on TinyMCE, which the backend names `kabinet/TinyMce`: `createKabinet({ plugins: [tinymce()] })`. */
export function tinymce(): KabinetPlugin {
  return { components: { 'kabinet/TinyMce': TinyMce } }
}
