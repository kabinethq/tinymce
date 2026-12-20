import type { InjectionKey } from 'vue'
import type { Editor } from './load'

/** What the app sets for every TinyMCE field, in JS: what the backend's JSON `options` can't hold (functions). */
export interface TinyMceConfig {
  /** TinyMCE options for every field, over kabinet's own; a field's `options` from the backend win over them. */
  options?: Record<string, unknown>
  /** Runs as each editor is set up, after kabinet's own setup: buttons, menus, shortcuts. `editor` is TinyMCE's. */
  setup?(editor: Editor & Record<string, any>): void
}

export const TinyMceConfigKey: InjectionKey<TinyMceConfig> = Symbol('tinymce-config')
