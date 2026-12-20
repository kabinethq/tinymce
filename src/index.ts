import type { KabinetPlugin } from '@kabinet/vue'
import type { Editor } from './load'
import TinyMce from './TinyMce.vue'
import { TinyMceConfigKey, type TinyMceConfig } from './config'

/** A RichEditor on TinyMCE, which the backend names `kabinet/TinyMce`: `createKabinet({ plugins: [tinymce()] })`. */
export function tinymce(config: TinyMceConfig = {}): KabinetPlugin {
  return {
    install: (app) => void app.provide(TinyMceConfigKey, config),
    components: { 'kabinet/TinyMce': TinyMce },
  }
}

export type { Editor, TinyMceConfig }
