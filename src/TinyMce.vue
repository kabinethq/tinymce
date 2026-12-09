<script setup vapor lang="ts">
// A RichEditor on TinyMCE (`kabinet/TinyMce`). TinyMCE is loaded from `src`, never bundled: from 7 on it is GPL or
// commercial, and the app picks which with `license_key`. Until it has loaded (or if it can't) the HTML is edited
// as text in the textarea it then replaces.
import { onBeforeUnmount, onMounted, useId, useTemplateRef, watch } from 'vue'
import { load, type Editor } from './load'

type Markup = { elements: string[]; attributes: string[] }

const SRC = 'https://cdn.jsdelivr.net/npm/tinymce@7.9.3/tinymce.min.js'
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
  /** More of TinyMCE's own options, such as `language` and `language_url`. */
  options?: Record<string, unknown>
}>()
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

/** The panel's look: `data-theme` on <html>, else the device's. Read once, when the editor opens. */
function dark() {
  const theme = document.documentElement.dataset.theme
  return theme === 'dark' || (!theme && matchMedia('(prefers-color-scheme: dark)').matches)
}

onMounted(async () => {
  try {
    const tinymce = await load(props.src ?? SRC)
    if (unmounted || !textarea.value) return
    const [created] = await tinymce.init({
      menubar: false,
      promotion: false,
      plugins: 'lists link table code',
      toolbar: 'blocks | bold italic | bullist numlist blockquote | link table | code',
      block_formats: 'Paragraph=p; Heading 2=h2; Heading 3=h3',
      skin: dark() ? 'oxide-dark' : 'oxide',
      content_css: dark() ? 'dark' : 'default',
      iframe_aria_text: props.label,
      ...props.options,
      target: textarea.value,
      license_key: props.license_key,
      readonly: props.readonly,
      valid_elements: validElements(),
      setup: (created: Editor) => created.on('input change undo redo', () => { model.value = created.getContent() }),
    })
    if (unmounted) created?.remove()
    else editor = created
  } catch (error) {
    console.error('kabinet/TinyMce: the editor did not load; the field edits HTML as text', error)
  }
})
onBeforeUnmount(() => {
  unmounted = true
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
    <small v-if="helper_text" :id="helper" data-part="helper">{{ helper_text }}</small>
    <small v-if="error" data-part="error">{{ error }}</small>
  </div>
</template>
