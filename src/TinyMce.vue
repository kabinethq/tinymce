<script setup vapor lang="ts">
// A RichEditor on TinyMCE (`kabinet/TinyMce`). TinyMCE is loaded from `src`, never bundled: from 7 on it is GPL or
// commercial, and the app picks which with `license_key`. Until it has loaded (or if it can't) the HTML is edited
// as text in the textarea it then replaces.
import { api, type Invalid } from '@kabinet/api'
import { canPickFiles, FieldKeyKey, FormRecordKey, locale, pickFile } from '@kabinet/vue'
import { computed, inject, onBeforeUnmount, onMounted, useId, useTemplateRef, watch } from 'vue'
import { load, type Editor } from './load'
import { TinyMceConfigKey } from './config'

type Markup = { elements: string[]; attributes: string[] }

const SRC = 'https://cdn.jsdelivr.net/npm/tinymce@7.9.3/tinymce.min.js'
// TinyMCE's own translations, by the panel's language; English is built in.
const LANGUAGES = 'https://cdn.jsdelivr.net/npm/tinymce-i18n@26.12.7/langs7/'
// The server's basic markup (protocol docs: BASIC) as TinyMCE rules, so the editor makes nothing a save would drop.
// `b` is written as `strong`, `i` as `em`, `strike` as `s`.
const BASIC = [
  'p', 'br', 'strong/b', 'em/i', 'u', 's/strike', 'code', 'pre', 'blockquote', 'h2', 'h3', 'ul', 'ol', 'li', 'hr', 'a[href]',
  'table', 'caption', 'colgroup[span]', 'col[span]', 'thead', 'tbody', 'tfoot', 'tr', 'th[colspan|rowspan]', 'td[colspan|rowspan]',
].join(',')

const model = defineModel<string | null>()
const props = defineProps<{
  label?: string; readonly?: boolean; error?: string; helper_text?: string; markup?: Markup
  /** The server keeps the HTML as given: so does the editor. */
  raw?: boolean
  /** The editor's script: TinyMCE 7 from jsDelivr by default, or HugeRTE, or the app's own copy. */
  src?: string
  /** `gpl`, or the app's commercial key. */
  license_key?: string
  /** More of TinyMCE's own options; they win over the field's, such as `language` and `language_url`. */
  options?: Record<string, unknown>
  /** The field takes pictures (since 1.18): each is uploaded at once and the text holds its URL. */
  attachments?: { accept: string[]; max_size: number }
  /** Shows how many characters the text has, markup left out (since 1.23). */
  show_count?: boolean
}>()
const count = computed(() => props.show_count ? [...(new DOMParser().parseFromString(model.value ?? '', 'text/html').body.textContent ?? '')].length : 0)
const form = inject(FormRecordKey, null)
const app = inject(TinyMceConfigKey, {})
const field = inject(FieldKeyKey, '')
const id = useId()
const helper = useId()
const textarea = useTemplateRef<HTMLTextAreaElement>('control')
let editor: Editor | undefined
let unmounted = false

/** What the server keeps: anything when `raw`; the field's whole `markup`, its attributes on every element (an
 * `@[…]` rule applies to the elements after it); else BASIC. */
function validElements() {
  if (props.raw) return '*[*]'
  if (!props.markup) return BASIC
  const attributes = props.markup.attributes.length ? [`@[${props.markup.attributes.join('|')}]`] : []
  return [...attributes, ...props.markup.elements].join(',')
}

type BlobInfo = { blob: () => Blob; filename: () => string }

/** Pictures pasted, dropped or picked go to the server at once (`attachments`); the text keeps the URL it answers
 * with as it is, not made relative to the panel. Without a form to put them in, the editor takes none. */
function pictures() {
  if (!props.attachments || !form) return {}
  const { resource, record } = form
  return {
    plugins: 'lists link table code image',
    toolbar: 'blocks | bold italic | bullist numlist blockquote | link image table | code',
    images_file_types: props.attachments.accept.map(extension => extension.replace('.', '')).join(','),
    convert_urls: false,
    images_upload_handler: (blob: BlobInfo, progress: (percent: number) => void) =>
      api.attachPicture({ resource, record: record?.id, field }, new File([blob.blob()], blob.filename()), done => progress(done * 100))
        .then(answer => answer.url)
        .catch((error: Invalid | Error) => Promise.reject({ message: 'errors' in error ? error.errors.file?.[0] ?? error.message : error.message, remove: true })),
  }
}

type PickerMeta = { filetype: 'image' | 'file' | 'media' }
/** A "browse" button in the link dialog, and in the picture dialog when the field takes pictures (the server keeps
 * `img` only then), when a plugin picks files (`pickFile`). */
function browsing() {
  if (!canPickFiles()) return {}
  return {
    file_picker_types: props.attachments && form ? 'file image' : 'file',
    file_picker_callback: (done: (url: string, meta: { text?: string; alt?: string }) => void, _value: string, meta: PickerMeta) =>
      void pickFile(meta.filetype === 'image' ? 'image' : 'file').then((file) => {
        if (file) done(file.url, meta.filetype === 'image' ? { alt: '' } : { text: file.name })
      }),
    convert_urls: false,
  }
}

/** The panel's look: `data-theme` on <html>, else the device's. */
const scheme = matchMedia('(prefers-color-scheme: dark)')
function dark() {
  const theme = document.documentElement.dataset.theme
  return theme === 'dark' || (!theme && scheme.matches)
}

/** The panel's language as TinyMCE names it (`pt_BR`), and where its translation is; none for English. */
function language() {
  const name = locale.value.replace('-', '_')
  return name.split('_')[0] === 'en' ? {} : { language: name, language_url: `${LANGUAGES}${name}.js` }
}

// TinyMCE takes its skin and language only when it opens: a change of either opens it again, on the same value.
let shown = ''
const looks = () => `${dark()}:${locale.value}`
function reopen() {
  if (editor && looks() !== shown) void open()
}
const observer = new MutationObserver(reopen)

/** The latest `open`: an earlier one still loading gives way to it. */
let opening = 0

async function open() {
  const mine = ++opening
  try {
    const tinymce = await load(props.src ?? SRC)
    if (unmounted || mine !== opening || !textarea.value) return
    editor?.remove()
    editor = undefined
    textarea.value.value = model.value ?? ''
    shown = looks()
    const [created] = await tinymce.init({
      menubar: false,
      promotion: false,
      plugins: 'lists link table code',
      toolbar: 'blocks | bold italic | bullist numlist blockquote | link table | code',
      block_formats: 'Paragraph=p; Heading 2=h2; Heading 3=h3',
      skin: dark() ? 'oxide-dark' : 'oxide',
      content_css: dark() ? 'dark' : 'default',
      iframe_aria_text: props.label,
      ...pictures(),
      ...browsing(),
      ...language(),
      ...app.options,
      ...props.options,
      target: textarea.value,
      license_key: props.license_key,
      readonly: props.readonly,
      valid_elements: validElements(),
      setup: (created: Editor) => {
        created.on('input change undo redo', () => { model.value = created.getContent() })
        app.setup?.(created)
      },
    })
    if (unmounted || mine !== opening) created?.remove()
    else editor = created
  } catch (error) {
    console.error('kabinet/TinyMce: the editor did not load; the field edits HTML as text', error)
  }
}

onMounted(() => {
  void open()
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  scheme.addEventListener('change', reopen)
})
watch(locale, reopen)
onBeforeUnmount(() => {
  unmounted = true
  observer.disconnect()
  scheme.removeEventListener('change', reopen)
  editor?.remove()
})

// A reset or a server sync replaces the value: show it, without echoing it back as an edit (setContent fires none).
watch(model, (value) => {
  if (editor && (value ?? '') !== editor.getContent()) editor.setContent(value ?? '')
})
watch(() => props.readonly, (readonly) => editor?.mode.set(readonly ? 'readonly' : 'design'))
</script>

<template>
  <div class="panel-field" data-kind="TinyMce" :data-state="error ? 'invalid' : undefined">
    <label data-part="label" :for="id">{{ label }}</label>
    <textarea :id="id" ref="control" data-part="control" :value="model ?? ''" :readonly="readonly"
      :aria-describedby="helper_text ? helper : undefined" :aria-invalid="error ? true : undefined"
      @input="model = ($event.target as HTMLTextAreaElement).value"></textarea>
    <small v-if="show_count" data-part="count">{{ count }}</small>
    <small v-if="helper_text" :id="helper" data-part="helper">{{ helper_text }}</small>
    <small v-if="error" data-part="error">{{ error }}</small>
  </div>
</template>
