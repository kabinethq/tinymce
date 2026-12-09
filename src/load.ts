/** The part of TinyMCE's API the field uses; HugeRTE's is the same. */
export interface Editor {
  getContent(): string
  setContent(html: string): void
  on(events: string, handler: () => void): void
  mode: { set(mode: 'readonly' | 'design'): void }
  remove(): void
}
export interface TinyMce { init(options: Record<string, unknown>): Promise<Editor[]> }

const scripts = new Map<string, Promise<TinyMce>>()

/** Each script once, however many editors use it. HugeRTE names its global `hugerte`. */
export function load(src: string): Promise<TinyMce> {
  let loading = scripts.get(src)
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const script = Object.assign(document.createElement('script'), { src, referrerPolicy: 'origin' })
      script.onload = () => {
        const global = window as { tinymce?: TinyMce; hugerte?: TinyMce }
        const editor = global.tinymce ?? global.hugerte
        if (editor) resolve(editor)
        else reject(new Error(`${src} defines neither tinymce nor hugerte`))
      }
      script.onerror = () => reject(new Error(`${src} did not load`))
      document.head.append(script)
    })
    scripts.set(src, loading)
  }
  return loading
}
